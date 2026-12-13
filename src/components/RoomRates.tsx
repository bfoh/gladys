import { formatRate, type Room } from '@/lib/property';

/** A room's nightly rates on its card, one line each: what the rate includes, then the price. */
export function RoomRates({ room }: { room: Room }) {
  return (
    <dl className="room__facts">
      {room.rates.map((rate) => (
        <div key={rate.id}>
          <dt>{rate.label ?? 'The room'}</dt>
          <dd>
            {formatRate(rate.ghs)} <span className="room__per">/ night</span>
          </dd>
        </div>
      ))}
      {room.rates.length === 0 ? (
        <div>
          <dt className="visually-hidden">Per night</dt>
          <dd>Rate on request</dd>
        </div>
      ) : null}
      {room.guests ? (
        <div>
          <dt>Sleeps</dt>
          <dd>Up to {room.guests}</dd>
        </div>
      ) : null}
    </dl>
  );
}
