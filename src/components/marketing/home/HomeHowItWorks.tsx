import { RtStickyFeature, type StickyItem } from '../ritim/interactive';
import { siteImage } from '../ritim/media';
import { HOW_IT_WORKS } from './how-it-works';

/**
 * How it works — four steps in the order they happen, each with its own
 * picture: on wide screens one sticky picture cross-fades with the active
 * step, below 1024 px every step shows its picture under the text.
 * The review flow is told once, the D1 way (§51): whatever the rating, the
 * next screen is the same, a review button and a private note.
 */
export default function HomeHowItWorks({ locale }: { locale: 'tr' | 'en' }) {
  const c = HOW_IT_WORKS[locale];
  const items: StickyItem[] = c.items.map(({ photo, ...item }) => {
    const image = siteImage(photo, locale);
    return { ...item, img: image.src, alt: image.alt };
  });
  return (
    <section id="nasil-calisir" className="rt-section" aria-labelledby="how-title">
      <div className="rt-container">
        <RtStickyFeature
          head={
            <>
              <h2 id="how-title" className="rt-t-h1">
                {c.title}
              </h2>
              <p className="rt-t-lead">{c.lead}</p>
            </>
          }
          items={items}
        />
      </div>
    </section>
  );
}
