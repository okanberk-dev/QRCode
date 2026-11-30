export type PlatformId =
  | "google"
  | "tripadvisor"
  | "airbnb"
  | "booking"
  | "yandex"
  | "yemeksepeti"
  | "trendyol"
  | "trendyol_go"
  | "getir"
  | "foursquare"
  | "yelp"
  | "trustpilot"
  | "zomato"
  | "custom";

export interface PlatformConfig {
  label: string;
  short: string;
  color: string;
  urlHost?: string;
}

export const PLATFORMS: Record<PlatformId, PlatformConfig> = {
  google: { label: "Google", short: "G", color: "#4285F4", urlHost: "g.page/r/..." },
  tripadvisor: { label: "Tripadvisor", short: "TA", color: "#34E0A1", urlHost: "tripadvisor.com/..." },
  // Airbnb resmi marka rengi (Rausch). Konaklama segmenti için.
  airbnb: { label: "Airbnb", short: "AB", color: "#FF5A5F", urlHost: "airbnb.com/rooms/..." },
  // Booking.com resmi mavi (#003580). Konaklama segmenti için ana review sürface.
  booking: { label: "Booking", short: "BK", color: "#003580", urlHost: "booking.com/hotel/..." },
  // Yandex resmi kırmızı. TR'de Google'a alternatif harita + review.
  yandex: { label: "Yandex", short: "YX", color: "#FC3F1D", urlHost: "yandex.com.tr/maps/..." },
  yemeksepeti: { label: "Yemeksepeti", short: "YS", color: "#FA0050", urlHost: "yemeksepeti.com/..." },
  trendyol: { label: "Uber Eats Trendyol Go", short: "UE", color: "#06C167", urlHost: "tgoapp.com/..." },
  trendyol_go: { label: "Uber Eats Trendyol Go", short: "UE", color: "#06C167", urlHost: "tgoapp.com/..." },
  getir: { label: "Getir Yemek", short: "GT", color: "#5D3EBC", urlHost: "getir.com/yemek/..." },
  foursquare: { label: "Foursquare", short: "4SQ", color: "#F94877", urlHost: "foursquare.com/..." },
  yelp: { label: "Yelp", short: "YLP", color: "#FF1A1A", urlHost: "yelp.com/..." },
  trustpilot: { label: "Trustpilot", short: "TP", color: "#00B67A", urlHost: "trustpilot.com/..." },
  zomato: { label: "Zomato", short: "ZM", color: "#CB202D", urlHost: "zomato.com/..." },
  custom: { label: "Özel link", short: "★", color: "#525252", urlHost: "..." },
};

interface PlatformChipProps {
  id: PlatformId | string;
  size?: number;
  withLabel?: boolean;
  className?: string;
}

export function PlatformChip({ id, size = 24, withLabel = false, className = "" }: PlatformChipProps) {
  const p = (PLATFORMS as Record<string, PlatformConfig>)[id] || PLATFORMS.custom;
  
  const isCustom = id === "custom" || !p;

  // Tüm logolar /public/platforms/ altında SVG olarak duruyor. Eski PNG
  // listesi 404 attığı için (dosyalar SVG olarak commit'lenmişti) yemeksepeti /
  // getir / trendyol kartlarında logo görünmüyordu — birleşik SVG path'ine
  // geçildi.
  let imgSrc = "";
  if (!isCustom) {
    const fileName = id === "trendyol" || id === "trendyol_go" ? "trendyol-go" : id;
    imgSrc = `/platforms/${fileName}.svg`;
  }

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      {!isCustom ? (
        <img
          src={imgSrc}
          alt={p.label}
          style={{
            width: size,
            height: size,
            borderRadius: 6,
            objectFit: "cover",
            flexShrink: 0,
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: size,
            height: size,
            borderRadius: 6,
            background: p.color,
            color: "#fff",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: Math.round(size * 0.42),
            fontWeight: 700,
            fontFamily: "var(--font-heading)",
            letterSpacing: "-0.03em",
            flexShrink: 0,
          }}
        >
          {p.short}
        </span>
      )}
      {withLabel && <span style={{ fontWeight: 600, fontSize: 13 }}>{p.label}</span>}
    </span>
  );
}

export default PlatformChip;
