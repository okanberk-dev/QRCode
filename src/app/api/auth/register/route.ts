import { NextRequest, NextResponse, after } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { BCRYPT_COST } from '@/lib/bcrypt-config';
import { signJwt } from '@/lib/auth';
import { rateLimit, getClientIp, maybeSweep } from '@/lib/rate-limit';
import { isStrongPassword } from '@/lib/validations';
import { verifyRecaptchaToken } from '@/lib/recaptcha';
import { recordLoginRiskScore } from '@/lib/login-risk';
import { recordConsentBatch } from '@/lib/legal/consent';
import { isSupportedLegalLocale, type LegalLocale } from '@/lib/legal/keys';
import { createUserSessionForToken } from '@/lib/user-session';
import { TEAM_MEMBER_PLAN } from '@/lib/workspace-access';
import { signupAttributionFromBody } from '@/lib/signup-attribution';

export async function POST(req: NextRequest) {
  try {
    maybeSweep();
    const ip = getClientIp(req.headers);

    // Rate limit: 5 registrations per IP per 30 minutes
    const ipLimit = await rateLimit(`register:ip:${ip}`, 5, 30 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: 'Çok fazla kayıt denemesi. Lütfen bir süre sonra tekrar deneyin.' },
        { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } },
      );
    }

    const { email, password, name, website, recaptchaToken, locale, inviteToken, marketingConsent, signupSource } = await req.json();
    const captchaLocale = locale === 'en' ? 'en' : 'tr';

    // Honeypot check
    if (website) {
      // Silently ignore or return success to trick the bot
      return NextResponse.json({ success: true, message: 'Registration received' }, { status: 201 });
    }

    const captcha = await verifyRecaptchaToken(req, recaptchaToken, 'auth_register', captchaLocale);
    if (!captcha.ok) {
      return NextResponse.json({ error: captcha.error }, { status: captcha.status });
    }

    // Validate required fields
    if (!email || !password) {
      return NextResponse.json(
        { error: 'E-posta ve şifre zorunludur.' },
        { status: 400 }
      );
    }

    if (!isStrongPassword(password)) {
      return NextResponse.json(
        { error: 'Şifre en az 8 karakter uzunluğunda olmalı, en az bir harf ve bir rakam içermelidir.' },
        { status: 400 }
      );
    }

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: 'Geçerli bir e-posta adresi girin.' },
        { status: 400 }
      );
    }

    // Create user only. Restaurant creation is deferred to onboarding — if the
    // user skips onboarding, no restaurant is created. See
    // /api/onboarding/complete for the auto-create path (bizName ≥ 2 chars).
    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    if (existingUser) {
      throw new Error('USER_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const normalizedEmail = email.toLowerCase().trim();

    // Invite link (Section 5 davet kabul akışı): the mail's link may land here
    // as /auth/register?inviteToken=… . A valid invite for this exact address
    // (still pending, not expired, no active seat in another workspace — same
    // guard as /api/team/accept-invite) makes a team member: no plan or trial
    // of their own, access follows the workspace owner
    // (src/lib/workspace-access.ts). The single-use token proves the inbox,
    // so the address counts as verified (accept-invite does the same).
    // Anything else is ignored and the visitor gets an ordinary owner account
    // with the 14-day trial.
    let invite: { id: string } | null = null;
    if (typeof inviteToken === 'string' && inviteToken.length >= 32) {
      try {
        const member = await prisma.teamMember.findUnique({
          where: { inviteToken },
          select: { id: true, email: true, status: true, inviteTokenExpiresAt: true },
        });
        const tokenValid =
          member &&
          member.email === normalizedEmail &&
          member.status === 'invited' &&
          (!member.inviteTokenExpiresAt || member.inviteTokenExpiresAt.getTime() > Date.now());
        if (tokenValid && member) {
          const otherActiveSeat = await prisma.teamMember.findFirst({
            where: { email: normalizedEmail, status: 'active', NOT: { id: member.id } },
            select: { id: true },
          });
          if (!otherActiveSeat) invite = { id: member.id };
        }
      } catch (err) {
        // DB hiccup — fall back to an owner account; /accept-invite still works.
        console.error('[register] invite lookup failed:', (err as Error).message);
      }
    }

    let user: User;
    if (invite) {
      const inviteId = invite.id;
      // User + seat in one transaction: a team member without an active seat
      // would sign in to an empty panel.
      user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: normalizedEmail,
            passwordHash,
            name: name?.trim() || null,
            role: 'team_member',
            plan: TEAM_MEMBER_PLAN,
            trialEndsAt: null,
            emailVerified: true,
          },
        });
        await tx.teamMember.update({
          where: { id: inviteId },
          data: { status: 'active', inviteToken: null, inviteTokenExpiresAt: null },
        });
        return created;
      });
    } else {
      const trialEndsAt = new Date();
      trialEndsAt.setDate(trialEndsAt.getDate() + 14);
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          name: name?.trim() || null,
          plan: 'trial',
          trialEndsAt,
          // First-touch attribution (CLAUDE.md §31.6), written once here.
          ...signupAttributionFromBody(signupSource),
        },
      });
    }
    const invitedAccepted = invite !== null;
    // Card checkout gate (billing spec §3.3): the score of this assessed sign-up.
    await recordLoginRiskScore(user.id, captcha);

    // Stage 31b §38.108 (§45'de genişletildi) — Kayıt onayı log'u (KVKK §10 +
    // 6502 sayılı TKHK m.4 uyumlu). UI'da 5 explicit checkbox (4 zorunlu + 1
    // opsiyonel ticari ileti) — 4. zorunlu checkbox içerik/yanıt sorumluluğu
    // onayıdır (Kabul Edilebilir Kullanım Politikası). RegisterForm submit
    // gate `allRequiredConsentsGiven` 4 zorunlu checkbox işaretlenmeden POST
    // atmaz, ek olarak server tarafında 4 zorunlu belge her durumda
    // log'lanır (defense-in-depth — formdan bypass'lanmış POST gelirse de
    // KVKK aydınlatma + sorumluluk yükümlülüğü kapsanır).
    //
    // Opsiyonel ticari-ileti (ETK m.6 — KVKK Açık Rıza + GDPR Art.7) sadece
    // kullanıcı checkbox'ı işaretlerse log'lanır; default false.
    {
      const ua = req.headers.get('user-agent');
      const localeRaw = typeof locale === 'string' ? locale.toLowerCase() : 'tr';
      const consentLocale: LegalLocale = isSupportedLegalLocale(localeRaw) ? localeRaw : 'tr';
      const consentItems: Array<{
        key: 'kullanim-sartlari' | 'gizlilik-politikasi' | 'kvkk-aydinlatma' | 'kabul-edilebilir-kullanim' | 'ticari-ileti';
        granted: boolean;
      }> = [
        { key: 'kullanim-sartlari', granted: true },
        { key: 'gizlilik-politikasi', granted: true },
        { key: 'kvkk-aydinlatma', granted: true },
        // §45 — İçerik/yanıt sorumluluğu onayı. RegisterForm submit gate 4
        // zorunlu checkbox'ı da kapsıyor; server tarafı defense-in-depth
        // olarak burada da her durumda log'lar.
        { key: 'kabul-edilebilir-kullanim', granted: true },
      ];
      if (marketingConsent === true) {
        consentItems.push({ key: 'ticari-ileti', granted: true });
      }
      void recordConsentBatch(
        {
          locale: consentLocale,
          subjectType: 'user',
          subjectId: user.id,
          source: 'register',
          ipAddress: ip ?? null,
          userAgent: ua,
        },
        consentItems,
      );
    }

    // Welcome email after the response — a Resend hiccup must not block
    // account creation; `after()` keeps the function alive until it's sent.
    // Not for an invited team member: the welcome mail is about setting up a
    // business and the owner's trial.
    const userLocale: 'tr' | 'en' = locale === 'en' ? 'en' : 'tr';
    if (!invitedAccepted) {
      after(async () => {
        try {
          const { sendWelcomeEmail } = await import('@/lib/email');
          await sendWelcomeEmail({ to: user.email, firstName: user.name, locale: userLocale });
        } catch (err) {
          console.error('[register] welcome mail failed', err);
        }
      });
    }

    // Sign tokens — no restaurantId yet; it's populated after onboarding completes.
    const token = await signJwt({
      userId: user.id,
      email: user.email,
      role: user.role,
      plan: user.plan,
      restaurantId: null,
    });

    const session = await createUserSessionForToken({
      req,
      userId: user.id,
      token,
      context: 'AUTH_REGISTER',
    });
    if (!session.ok) {
      return NextResponse.json({ error: session.error }, { status: 500 });
    }

    const isSecure = process.env.NODE_ENV === 'production' && 
                     (req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:');

    const response = NextResponse.json(
      {
        success: true,
        invitedAccepted,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          plan: user.plan,
          trialEndsAt: user.trialEndsAt,
        },
      },
      { status: 201 }
    );

    response.cookies.set('user_token', token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/',
    });

    response.cookies.set('admin_token', '', {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      maxAge: 0,
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('[AUTH_REGISTER]', error);

    if (error instanceof Error && error.message === 'USER_EXISTS') {
      return NextResponse.json(
        { error: 'Bu e-posta adresiyle zaten bir hesap mevcut.' },
        { status: 409 }
      );
    }

    // Prisma Connection Timeout
    const errCode = (error as { code?: string })?.code;
    if (errCode === 'P2024') {
      return NextResponse.json(
        { error: 'Veritabanı bağlantı zaman aşımı. Lütfen biraz bekleyip tekrar deneyin.' },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'Bir hata oluştu. Lütfen tekrar deneyin.' },
      { status: 500 }
    );
  }
}
