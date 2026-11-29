import { color, font } from '../brand';
import { Icon } from './icon';

/** The mark from the website header: a mountain in a rounded square. */
export function LogoMark({
  size,
  background = color.white,
  foreground = color.primary,
}: {
  size: number;
  background?: string;
  foreground?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: size * 0.26,
        background,
        boxShadow: '0 24px 60px rgba(0,0,0,0.25)',
      }}>
      <Icon name="mountain" size={size * 0.56} color={foreground} strokeWidth={2.3} />
    </div>
  );
}

export function Wordmark({ size, fill = color.white }: { size: number; fill?: string }) {
  return (
    <div
      style={{
        fontFamily: font.headline,
        fontWeight: 800,
        fontSize: size,
        letterSpacing: '-0.04em',
        lineHeight: 1,
        color: fill,
      }}>
      AkyatPH
    </div>
  );
}
