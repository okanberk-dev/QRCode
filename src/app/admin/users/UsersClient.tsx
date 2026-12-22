'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { AlertTriangle, Check, ExternalLink, Key, Mail, Pencil, Plus, Trash2, Loader2, Store, User, ShieldCheck, UserCog, Search } from 'lucide-react';
import { useAdminTranslation } from '@/components/admin/AdminTranslationProvider';
import { adminRoleLabel } from '@/components/admin/admin-nav';
import { AlertBanner, Badge, Modal, PageHeader, useConfirmDialog } from '@/components/ui';
import { useDebouncedUrlInput, useUrlFilter } from '@/hooks/useUrlFilter';

interface User {
  id: string;
  username: string;
  email: string | null;
  role: string;
  restaurantId: string | null;
  restaurant: { name: string } | null;
}

interface Restaurant {
  id: string;
  name: string;
}

// Centralised role display — `staff` is the new granular tier (CLAUDE.md
// §37.2 RBAC infrastructure). Sidebar already filters by per-resource
// `AdminPermission` grants for staff; here we just surface the label/badge.
type RoleBadgeKind = 'info' | 'ok' | 'lime';
function roleBadgeKind(role: string): RoleBadgeKind {
  if (role === 'superadmin') return 'info';
  if (role === 'staff') return 'lime';
  return 'ok';
}
function roleBadgeIcon(role: string) {
  if (role === 'superadmin') return <ShieldCheck size={11} strokeWidth={2} />;
  if (role === 'staff') return <UserCog size={11} strokeWidth={2} />;
  return <Store size={11} strokeWidth={2} />;
}

interface UsersClientProps {
  initialUsers?: User[];
  initialRestaurants?: Restaurant[];
  /** Total admin count (server prefetch). Drives "Daha fazla yükle". */
  initialTotal?: number;
}

// /api/admin/users and /api/restaurants cap a page at 100 rows.
const PAGE_SIZE = 100;

function listFrom<T>(body: unknown): T[] {
  if (Array.isArray(body)) return body as T[];
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as T[]) : [];
}

/**
 * Every business (active + paused) for the manager scope picker. The API
 * defaults to 20 active rows, which hid businesses beyond the first page
 * once the list refetched after a save.
 */
async function fetchRestaurantOptions(): Promise<Restaurant[] | null> {
  const all: Restaurant[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`/api/restaurants?status=all&limit=${PAGE_SIZE}&page=${page}&fields=options`);
    if (!res.ok) return page === 1 ? null : all;
    const body = await res.json();
    all.push(...listFrom<Restaurant>(body).map((r) => ({ id: r.id, name: r.name })));
    const totalPages = (body as { meta?: { totalPages?: number } } | null)?.meta?.totalPages ?? 1;
    if (page >= totalPages) break;
  }
  return all.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export default function UsersClient({ initialUsers, initialRestaurants, initialTotal }: UsersClientProps) {
  const { locale } = useAdminTranslation();
  const isTr = locale !== 'en';
  // §40.10 server-hydration — initialUsers undefined ise client'ta fetch yapılır,
  // doluysa çift skeleton flash önlenir.
  const [users, setUsers] = useState<User[]>(initialUsers ?? []);
  const [total, setTotal] = useState<number>(initialTotal ?? initialUsers?.length ?? 0);
  const [loadedPage, setLoadedPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  // PR4 — URL synced search (useUrlFilter §28).
  const filters = useUrlFilter({ search: '' });
  // The field keeps its own value and writes the URL debounced — binding it
  // straight to the URL lost keystrokes during each router round trip.
  const search = useDebouncedUrlInput(filters.values.search, (v) => filters.set('search', v));
  const searchTerm = search.input;
  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants ?? []);
  const skipFirstFetchRef = useRef(initialUsers !== undefined);
  
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<string | null>(null);
  const [confirmDialog, askConfirm] = useConfirmDialog();
  
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    role: 'manager',
    restaurantId: ''
  });

  const [isNewRestaurant, setIsNewRestaurant] = useState(false);
  const [restaurantData, setRestaurantData] = useState({
    name: '',
    slug: '',
    address: '',
    phone: ''
  });
  const [isManualSlug, setIsManualSlug] = useState(false);

  const fetchData = async () => {
    try {
      setFetchError(null);
      const usersRes = await fetch(`/api/admin/users?limit=${PAGE_SIZE}&page=1`);
      if (usersRes.ok) {
        // /api/admin/users returns { data, meta } — never assign the raw
        // response or .filter() downstream will crash.
        const usersData = await usersRes.json();
        const list = listFrom<User>(usersData);
        setUsers(list);
        setTotal(typeof usersData?.meta?.total === 'number' ? usersData.meta.total : list.length);
        setLoadedPage(1);
      } else {
        setFetchError('Yöneticiler getirilemedi. Lütfen sayfayı yenileyin.');
      }

      const options = await fetchRestaurantOptions();
      if (options) setRestaurants(options);
    } catch (e) {
      console.error(e);
      setFetchError('Bağlantı hatası — yöneticiler şu an gelmiyor.');
    }
  };

  const loadMoreUsers = async () => {
    setLoadingMore(true);
    try {
      const nextPage = loadedPage + 1;
      const res = await fetch(`/api/admin/users?limit=${PAGE_SIZE}&page=${nextPage}`);
      if (!res.ok) {
        setFetchError('Yöneticiler getirilemedi. Lütfen sayfayı yenileyin.');
        return;
      }
      const body = await res.json();
      const list = listFrom<User>(body);
      setUsers((prev) => {
        const seen = new Set(prev.map((u) => u.id));
        return [...prev, ...list.filter((u) => !seen.has(u.id))];
      });
      if (typeof body?.meta?.total === 'number') setTotal(body.meta.total);
      setLoadedPage(nextPage);
    } catch (e) {
      console.error(e);
      setFetchError('Bağlantı hatası — yöneticiler şu an gelmiyor.');
    } finally {
      setLoadingMore(false);
    }
  };

  const term = searchTerm.trim().toLocaleLowerCase('tr');
  const visibleUsers = term
    ? users.filter((u) =>
        [u.username, u.email ?? '', u.restaurant?.name ?? ''].some((v) =>
          v.toLocaleLowerCase('tr').includes(term),
        ),
      )
    : users;

  useEffect(() => {
    if (skipFirstFetchRef.current) {
      skipFirstFetchRef.current = false;
      return;
    }
    fetchData();
  }, []);

  const handleEdit = (user: User) => {
    setEditingId(user.id);
    setFormData({
      username: user.username,
      email: user.email || '',
      password: '', // Şifreyi boş bırak, sadece değişmek istiyorsa doldursun
      role: user.role,
      restaurantId: user.restaurantId || ''
    });
    setIsNewRestaurant(false);
    setShowModal(true);
  };

  const handleNameChange = (name: string) => {
    if (isManualSlug) {
      setRestaurantData(prev => ({ ...prev, name }));
      return;
    }

    const slug = name
      .toLowerCase()
      .replace(/[çÇ]/g, 'c')
      .replace(/[ğĞ]/g, 'g')
      .replace(/[ıİ]/g, 'i')
      .replace(/[öÖ]/g, 'o')
      .replace(/[şŞ]/g, 's')
      .replace(/[üÜ]/g, 'u')
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    
    setRestaurantData(prev => ({ ...prev, name, slug }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (formData.role === 'manager' && !editingId) {
      if (!isNewRestaurant && !formData.restaurantId) {
        setError('Lütfen mevcut bir restoran seçin veya yeni oluşturun.');
        return;
      }
      if (isNewRestaurant && (!restaurantData.name || !restaurantData.slug)) {
        setError('Yeni restoran için mekan adı ve URL zorunludur.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload = {
        ...formData,
        isNewRestaurant,
        restaurantData: isNewRestaurant ? restaurantData : undefined
      };

      const url = editingId ? `/api/admin/users/${editingId}` : '/api/admin/users';
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      
      if (!res.ok) {
        setError(data.error || `Yönetici ${editingId ? 'güncellenemedi' : 'oluşturulamadı'}`);
      } else {
        setShowModal(false);
        setEditingId(null);
        setFormData({ username: '', email: '', password: '', role: 'manager', restaurantId: '' });
        setIsNewRestaurant(false);
        setRestaurantData({ name: '', slug: '', address: '', phone: '' });
        setIsManualSlug(false);
        fetchData();
      }
    } catch {
      setError('Bağlantı hatası oluştu, lütfen tekrar deneyin.');
    }
    setIsSubmitting(false);
  };

  const doDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setPageNotice(data.error || 'Silme işlemi başarısız');
      } else {
        fetchData();
      }
    } catch (e) {
      console.error(e);
      setPageNotice('Bağlantı hatası oluştu, lütfen tekrar deneyin.');
    }
  };

  const handleDelete = (id: string) => {
    askConfirm({
      title: 'Yöneticiyi sil?',
      body: 'Bu yöneticinin erişimi geri alınamaz şekilde kapatılacak.',
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      variant: 'danger',
      onConfirm: () => doDelete(id),
    });
  };

  // §40.10 clean slate — skeleton return kaldırıldı; data gelene kadar
  // boş zemin (page header + tab/filter chrome görünür kalır).
  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4 space-y-4">
      <PageHeader
        eyebrow="YÖNETİCİLER"
        title="Yöneticiler"
        description="Buaze sistem yöneticilerini ve restoran yöneticisi hesaplarını tanımla."
        actions={
          <button
            onClick={() => { setEditingId(null); setFormData({ username: '', email: '', password: '', role: 'manager', restaurantId: '' }); setShowModal(true); }}
            className="bz-btn-primary"
          >
            <Plus size={14} strokeWidth={2} />
            Yeni yönetici
          </button>
        }
      />

      {fetchError && (
        <AlertBanner kind="danger" onDismiss={() => setFetchError(null)}>
          {fetchError}
        </AlertBanner>
      )}

      {pageNotice && (
        <AlertBanner kind="danger" onDismiss={() => setPageNotice(null)}>
          {pageNotice}
        </AlertBanner>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A3A3A3]" size={14} strokeWidth={2} />
        <input
          type="text"
          inputMode="search"
          autoCorrect="off"
          spellCheck={false}
          placeholder={
            isTr ? 'Kullanıcı adı, e-posta veya işletme ara...' : 'Search by username, email or business...'
          }
          aria-label={isTr ? 'Yönetici ara' : 'Search admins'}
          value={searchTerm}
          onChange={(e) => search.setInput(e.target.value)}
          className="bz-input"
          style={{ paddingLeft: 36 }}
        />
      </div>

      <div className="bg-white rounded-[20px] sm:rounded-[24px] border border-pn-line overflow-hidden">
        <div className="overflow-x-auto scrollbar-hide">
          <table className="w-full text-left border-collapse sm:min-w-[600px]">
            <thead>
              <tr className="bg-[#000000] text-[13px] font-medium text-white/80">
                <th className="px-3 py-4 sm:px-6">YÖNETİCİ</th>
                <th className="hidden md:table-cell px-3 py-4 sm:px-6">ROL / YETKİ</th>
                <th className="hidden md:table-cell px-3 py-4 sm:px-6">RESTORAN / ŞUBE</th>
                <th className="px-3 py-4 sm:px-6 text-right">EYLEMLER</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pn-line text-sm">
              {visibleUsers.map(user => (
                <tr key={user.id} className="hover:bg-pn-accent-soft/30 transition-all border-b border-pn-line group">
                  <td className="px-3 py-4 sm:px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 shrink-0 rounded-[20px] bg-[#FFFFFF] border border-pn-line flex items-center justify-center text-[#525252] group-hover:text-pn-ink group-hover:bg-pn-accent-soft transition-colors">
                        <User size={18} strokeWidth={2} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="font-medium text-pn-ink text-[14px] truncate block hover:underline"
                        >
                          {user.username}
                        </Link>
                        {user.email ? (
                          <span className="text-[12px] text-[#737373] truncate flex items-center gap-1 mt-0.5">
                            <Mail size={10} strokeWidth={2} />
                            {user.email}
                          </span>
                        ) : (
                          <span
                            className="text-[12px] text-[#D97706] truncate flex items-center gap-1 mt-0.5"
                            title="Kurtarma e-postası yoksa şifremi unuttum akışı çalışmaz"
                          >
                            <AlertTriangle size={10} strokeWidth={2} />
                            Kurtarma e-postası yok
                          </span>
                        )}
                        {/* Mobile-only badges */}
                        <div className="md:hidden flex items-center gap-1.5 flex-wrap mt-1.5">
                          <Badge kind={roleBadgeKind(user.role)}>
                            {adminRoleLabel(user.role, locale === 'en' ? 'en' : 'tr')}
                          </Badge>
                          {user.restaurant && (
                            <Badge kind="ghost">{user.restaurant.name}</Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="hidden md:table-cell px-3 py-4 sm:px-6">
                    <Badge kind={roleBadgeKind(user.role)}>
                      {roleBadgeIcon(user.role)}
                      {adminRoleLabel(user.role, locale === 'en' ? 'en' : 'tr')}
                    </Badge>
                  </td>
                  <td className="hidden md:table-cell px-4 py-4 sm:px-8 sm:py-6">
                    <div className="flex items-center gap-2 font-medium text-pn-ink-2 text-[13px] sm:text-sm">
                      {user.restaurant ? (
                        <span className="text-pn-ink font-medium line-clamp-1">{user.restaurant.name.toUpperCase()}</span>
                      ) : (
                        <span className="text-[#6B7280] italic">SİSTEM GENELİ</span>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-4 sm:px-8 sm:py-6 text-right">
                    <div className="flex items-center justify-end gap-2 sm:gap-3">
                      {user.role !== 'superadmin' && (
                        <Link
                          href={`/admin/users/${user.id}/permissions`}
                          className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center text-pn-ink bg-white border border-pn-line rounded-[20px] hover:bg-pn-accent-soft active:translate-y-1 active:shadow-none transition-all"
                          title="Yetkileri yönet"
                          aria-label={`${user.username} yetkileri yönet`}
                        >
                          <Key size={16} strokeWidth={2} />
                        </Link>
                      )}
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center text-pn-ink bg-white border border-pn-line rounded-[20px] hover:bg-pn-canvas active:translate-y-1 active:shadow-none transition-all"
                        title="Detay"
                        aria-label={`${user.username} detayını aç`}
                      >
                        <ExternalLink size={16} strokeWidth={2} />
                      </Link>
                      <button
                        onClick={() => handleEdit(user)}
                        className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center text-pn-ink bg-white border border-pn-line rounded-[20px] hover:bg-pn-accent hover:text-white active:translate-y-1 active:shadow-none transition-all"
                        title="Düzenle"
                        aria-label={`${user.username} düzenle`}
                      >
                        <Pencil size={16} strokeWidth={2} />
                      </button>
                      <button
                        onClick={() => handleDelete(user.id)}
                        className="w-11 h-11 sm:w-10 sm:h-10 flex items-center justify-center text-white bg-[#991B1B] border border-pn-line rounded-[20px] hover:bg-[#7F1D1D] active:translate-y-1 active:shadow-none transition-all"
                        title="Sil"
                        aria-label={`${user.username} sil`}
                      >
                        <Trash2 size={18} strokeWidth={2} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {term && visibleUsers.length === 0 && users.length > 0 && (
        <p className="px-1 text-[13px] text-[#737373]">
          &quot;{searchTerm.trim()}&quot; ile eşleşen yönetici bulunamadı.
          {users.length < total ? ' Arama yalnızca yüklenen yöneticilerde yapılır.' : ''}
        </p>
      )}

      {users.length < total && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-[12px] text-[#737373]">
            {users.length} / {total} yönetici yüklendi
          </p>
          <button
            type="button"
            onClick={loadMoreUsers}
            disabled={loadingMore}
            className="bz-btn-ghost disabled:opacity-50"
          >
            {loadingMore ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} strokeWidth={2} />}
            Daha fazla yükle
          </button>
        </div>
      )}

      {showModal && (
        <Modal
          size={640}
          onClose={() => { setShowModal(false); setEditingId(null); setError(''); }}
          title={
            <div>
              <p className="text-[13px] font-medium text-[#737373]">{editingId ? 'Düzenle' : 'Yeni kayıt'}</p>
              <h2 className="mt-1 text-[20px] font-medium tracking-[-0.015em] text-pn-ink">
                {editingId ? 'Yöneticiyi düzenle' : 'Yeni yönetici ekle'}
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-[#525252]">
                {editingId
                  ? 'Yönetici yetkilerini ve bilgilerini güncelleyin.'
                  : 'Sisteme yeni bir Buaze yöneticisi veya restoran yöneticisi tanımlayın.'}
              </p>
            </div>
          }
        >
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && <AlertBanner kind="danger">{error}</AlertBanner>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[12px] font-medium text-[#6B7280]  ml-1">Kullanıcı Adı</label>
                  <input
                    type="text"
                    required
                    disabled={!!editingId} // Kullanıcı adı değiştirilemez (Prisma unique constrain)
                    value={formData.username}
                    onChange={(e) => setFormData({...formData, username: e.target.value.toLowerCase()})}
                    className={`w-full px-4 sm:px-6 py-3.5 sm:py-4 rounded-[20px] border border-pn-line bg-[#FFFFFF] focus:ring-2 focus:ring-pn-accent outline-none text-[15px] font-medium transition-all ${editingId ? 'opacity-50 cursor-not-allowed shadow-none' : ''}`}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[12px] font-medium text-[#6B7280]  ml-1">
                    {editingId ? 'Şifre (Değiştirmek için)' : 'Yeni Şifre'}
                  </label>
                  <input
                    type="password"
                    required={!editingId}
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    placeholder={editingId ? 'Değişmeyecekse boş bırakın' : '••••••••'}
                    className="w-full px-4 sm:px-6 py-3.5 sm:py-4 rounded-[20px] border border-pn-line bg-[#FFFFFF] focus:ring-2 focus:ring-pn-accent outline-none text-[15px] font-medium transition-all placeholder:text-[13px] placeholder:font-medium"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[12px] font-medium text-[#6B7280] ml-1 flex items-center gap-1.5">
                  <Mail size={11} strokeWidth={2} />
                  Kurtarma e-postası
                  <span className="text-[12px] font-normal text-[#A3A3A3] normal-case">
                    (şifremi unuttum için zorunlu)
                  </span>
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value.trim()})}
                  placeholder="ornek@buaze.com"
                  className="w-full px-4 sm:px-6 py-3.5 sm:py-4 rounded-[20px] border border-pn-line bg-[#FFFFFF] focus:ring-2 focus:ring-pn-accent outline-none text-[15px] font-medium transition-all placeholder:text-[13px] placeholder:font-medium"
                />
                <p className="text-[12px] text-[#737373] ml-1 leading-[1.55]">
                  Bu hesabın şifresini unuttuğunda kurtarma kodu bu adrese gider. Boş
                  bırakılırsa kullanıcı kendi profilinden ekleyebilir.
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-[12px] font-medium text-[#6B7280]  ml-1">Sistem Yetki Seviyesi</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({...formData, role: e.target.value, restaurantId: ''})}
                  className="bz-input w-full cursor-pointer rounded-[20px] py-3.5 text-sm font-medium sm:py-4"
                >
                  <option value="manager">RESTORAN YÖNETİCİSİ</option>
                  <option value="staff">GÖREVLİ (BUAZE — KISITLI)</option>
                  <option value="superadmin">BUAZE YÖNETİCİSİ (SİSTEM GENELİ)</option>
                </select>
                {formData.role === 'staff' && (
                  <p className="text-[12px] text-[#737373] ml-1 leading-[1.55]">
                    Görevli hesabı varsayılan olarak sadece Dashboard + Profil görür.
                    Kaydettikten sonra <span className="font-medium text-pn-ink">Yetkileri yönet</span>
                    {' '}ile hangi bölümleri görüp düzenleyebileceğini tek tek seçin.
                  </p>
                )}
              </div>

              {formData.role === 'manager' && (
                <div className="bg-[#FFFFFF] rounded-[20px] sm:rounded-[24px] p-4 sm:p-6 md:p-8 border border-pn-line space-y-4 sm:space-y-6 md:space-y-8">
                  <div className="flex gap-4 p-2 bg-white border border-pn-line rounded-[20px]">
                    <button
                      type="button"
                      disabled={!!editingId}
                      onClick={() => setIsNewRestaurant(false)}
                      className={`flex-1 py-3 text-[13px] font-medium rounded-[20px] transition-all ${!isNewRestaurant ? 'bg-pn-accent text-white' : 'text-[#6B7280] hover:text-pn-ink disabled:opacity-50'}`}
                    >
                      MEVCUT İŞLETME
                    </button>
                    {!editingId && (
                      <button
                        type="button"
                        onClick={() => setIsNewRestaurant(true)}
                        className={`flex-1 py-3 text-[13px] font-medium rounded-[20px] transition-all ${isNewRestaurant ? 'bg-pn-accent text-white' : 'text-[#6B7280] hover:text-pn-ink'}`}
                      >
                        YENİ OLUŞTUR
                      </button>
                    )}
                  </div>

                  {!isNewRestaurant ? (
                    <div className="space-y-2">
                      <label className="text-[12px] font-medium text-[#6B7280]  ml-1">Bağlı Olduğu İşletme</label>
                      <select
                        required={!isNewRestaurant}
                        value={formData.restaurantId}
                        onChange={(e) => setFormData({...formData, restaurantId: e.target.value})}
                        className="bz-input w-full cursor-pointer rounded-[20px] py-4 text-sm font-medium"
                      >
                        <option value="">İŞLETME SEÇİN...</option>
                        {restaurants.map(r => (
                          <option key={r.id} value={r.id}>{r.name.toUpperCase()}</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="space-y-2">
                        <label className="text-[12px] font-medium text-[#6B7280]  ml-1">Yeni İşletme Adı *</label>
                        <input
                          type="text"
                          required={isNewRestaurant}
                          value={restaurantData.name}
                          onChange={(e) => handleNameChange(e.target.value)}
                          placeholder="Örn: Gourmet Eats Ankara"
                          className="w-full px-5 py-4 rounded-[20px] border border-pn-line focus:ring-2 focus:ring-pn-accent bg-white outline-none text-sm font-medium"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[12px] font-medium text-[#6B7280]  ml-1">Sistem URL&apos;i (Otomatik) *</label>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-medium text-[#6B7280]">buaze.com/r/</span>
                          <input
                            type="text"
                            required={isNewRestaurant}
                            value={restaurantData.slug}
                            onChange={(e) => {
                              setRestaurantData(prev => ({ ...prev, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }));
                              setIsManualSlug(true);
                            }}
                            placeholder="gourmet-eats"
                            className="flex-1 px-5 py-4 rounded-[20px] border border-pn-line focus:ring-2 focus:ring-pn-accent bg-white outline-none text-sm font-medium tracking-tight"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 mt-2 border-t border-pn-line">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); setEditingId(null); setError(''); }}
                  className="bz-btn-ghost"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bz-btn-primary disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <Loader2 className="animate-spin" size={14} strokeWidth={2} />
                  ) : editingId ? (
                    <Check size={14} strokeWidth={2} />
                  ) : (
                    <Plus size={14} strokeWidth={2} />
                  )}
                  {editingId ? 'Güncellemeyi kaydet' : 'Hesabı oluştur'}
                </button>
              </div>
            </form>
        </Modal>
      )}
      {confirmDialog}
    </div>
  );
}
