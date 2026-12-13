'use client';

import { choiceValue, formatRate, roomsByRate } from '@/lib/property';
import { SELECT_ROOM_EVENT } from '@/lib/scene';
import { Arrow } from './Arrow';
import { RoomName } from './RoomName';

const select = (value: string) => window.dispatchEvent(new CustomEvent(SELECT_ROOM_EVENT, { detail: value }));

/**
 * Every room and what it costs, straight after the tour and on its closing colour. Rooms the film
 * does not visit (no picture yet) appear here too. Each line's link pre-selects it in the form.
 */
export function Rates() {
  if (!roomsByRate.some((room) => room.rates.length > 0)) return null;
  return (
    <section id="rates" className="rates" aria-labelledby="rates-title">
      <div className="rates__inner">
        <div className="rates__head">
          <h2 id="rates-title" className="rates__title">
            Rooms and rates.
          </h2>
          <p className="rates__note">Prices are per night and include tax.</p>
        </div>
        <ul className="rates__list">
          {roomsByRate.map((room) => (
            <li className="rates__room" key={room.id}>
              <h3 className="rates__name">
                <RoomName name={room.name} />
                {room.still ? null : <span className="rates__aside">Not pictured yet</span>}
              </h3>
              <ul className="rates__options">
                {(room.rates.length ? room.rates : [null]).map((rate) => (
                  <li className="rates__option" key={rate?.id ?? 'open'}>
                    <span className="rates__label">{rate?.label}</span>
                    <span className="rates__price">{rate ? formatRate(rate.ghs) : 'Rate on request'}</span>
                    <a
                      className="rates__link"
                      href="#plan"
                      aria-label={`Enquire: ${room.name}${rate?.label ? `, ${rate.label}` : ''}`}
                      onClick={() => select(rate ? choiceValue(room, rate) : room.id)}
                    >
                      Enquire
                      <Arrow />
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
