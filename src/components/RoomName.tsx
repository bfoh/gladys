/**
 * A room's name in the display face. That face draws "/" as a hairline that disappears on
 * screen, so a slash ("Twin/Family Room") is set in the text face instead.
 */
export function RoomName({ name }: { name: string }) {
  return name.split('/').map((part, i) => (
    <span key={i}>
      {i > 0 ? <span className="room-slash">/</span> : null}
      {part}
    </span>
  ));
}
