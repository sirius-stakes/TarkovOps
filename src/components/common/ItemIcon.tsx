import { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Coins,
  Cpu,
  Crosshair,
  FileText,
  KeyRound,
  Package,
  Pill,
  Shield,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { classNames } from '../../utils/format';

interface ItemIconProps {
  itemId?: string | null;
  iconLink?: string | null;
  gridImageLink?: string | null;
  name: string;
  categories?: string[] | null;
  size?: 'sm' | 'md' | 'lg';
  /** Wide 2x1-style slot used in roadmap targets and reward rows. */
  wide?: boolean;
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<ItemIconProps['size']>, string> = {
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-14 w-14',
};

const WIDE_SIZE_CLASS: Record<NonNullable<ItemIconProps['size']>, string> = {
  sm: 'h-9 w-14',
  md: 'h-11 w-[4.5rem]',
  lg: 'h-14 w-24',
};

interface CategoryMatch {
  pattern: RegExp;
  icon: LucideIcon;
}

const CATEGORY_MATCHERS: CategoryMatch[] = [
  { pattern: /ammo|cartridge|shell|bullet|弾薬/i, icon: Crosshair },
  { pattern: /weapon|rifle|pistol|smg|shotgun|sniper|grenade|武器|銃/i, icon: Crosshair },
  { pattern: /mod|handguard|stock|barrel|receiver|mount|grip|muzzle|scope|sight|パーツ/i, icon: Wrench },
  { pattern: /key|keycard|鍵/i, icon: KeyRound },
  { pattern: /med|drug|stim|injector|bandage|splint|first aid|医療|薬/i, icon: Pill },
  { pattern: /money|cash|rouble|dollar|euro|currency|現金|通貨/i, icon: Coins },
  { pattern: /electronic|battery|gpu|graphics|computer|flash drive|ssd|電化|基板/i, icon: Cpu },
  { pattern: /armor|helmet|rig|backpack|gear|armband|eyewear|face|防具|ヘルメット/i, icon: Shield },
  { pattern: /container|case|bag|box|ケース|コンテナ|バッグ/i, icon: Box },
  { pattern: /info|intel|document|folder|情報|書類/i, icon: FileText },
];

function pickFallbackIcon(categories: string[] | null | undefined, name: string): LucideIcon {
  const haystack = `${(categories ?? []).join(' ')} ${name}`;
  for (const matcher of CATEGORY_MATCHERS) {
    if (matcher.pattern.test(haystack)) return matcher.icon;
  }
  return Package;
}

/**
 * Item thumbnail in an EFT-style dark inventory slot. Falls back to a category
 * glyph when the CDN image is missing, blocked, or fails to load.
 */
const FALLBACK_ICON_BASE = 'https://assets.tarkov.dev';

export function ItemIcon({
  itemId,
  iconLink,
  gridImageLink,
  name,
  categories,
  size = 'md',
  wide = false,
  className,
}: ItemIconProps) {
  const sources = useMemo(() => {
    const list: string[] = [];
    if (iconLink) list.push(iconLink);
    if (gridImageLink) list.push(gridImageLink);
    if (itemId && list.length === 0) {
      list.push(`${FALLBACK_ICON_BASE}/${itemId}-icon.webp`);
    }
    return list;
  }, [iconLink, gridImageLink, itemId]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [iconLink, gridImageLink, itemId]);

  const src = sources[attempt] ?? null;
  const FallbackIcon = pickFallbackIcon(categories, name);

  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className={classNames(
        'item-slot',
        wide ? WIDE_SIZE_CLASS[size] : SIZE_CLASS[size],
        className,
      )}
    >
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setAttempt((current) => current + 1)}
        />
      ) : (
        <FallbackIcon className="h-4 w-4 text-muted/70" strokeWidth={1.5} />
      )}
      {wide && (
        <span className="slot-label">{categories?.[0]?.slice(0, 3).toUpperCase() ?? 'ITEM'}</span>
      )}
    </span>
  );
}
