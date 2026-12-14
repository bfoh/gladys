'use client';

import { useRef, useState } from 'react';
import { choiceValue, formatRate, isPictured, roomsByRate, type Room } from '@/lib/property';
import { SELECT_ROOM_EVENT } from '@/lib/scene';
import { Arrow } from './Arrow';
import { Band } from './Band';
import { RoomName } from './RoomName';

const select = (value: string) => window.dispatchEvent(new CustomEvent(SELECT_ROOM_EVENT, { detail: value }));

/** The tour ends in the Twin/Family Room, so the arch first opens on another: the dearest with a picture. */
const FIRST = [...roomsByRate].reverse().find((room) => room.still)?.id ?? null;

/** What the small pictures are, said once above the list; the arch says it for each room in its caption. */
const PHOTOS = roomsByRate.filter((room) => room.photo).map((room) => room.name);
const PICTURES = PHOTOS.length ? `${PHOTOS.join(' and ')}: photograph. Other pictures are 3D renderings.` : 'Pictures are 3D renderings.';

/** A pointer crossing the list on its way somewhere else does not open every room it passes. */
const INTENT_MS = 90;

/** The arch, shut: two leaves meeting under the gate's scrollwork. For a room nobody has pictured yet. */
function Shut() {
  return (
    <span className="arch__shut">
      <span className="arch__leaf" />
      <span className="arch__leaf" />
      <img className="arch__crest" src="/media/ornament/crest.svg" width={44} height={56} alt="" loading="lazy" decoding="async" />
    </span>
  );
}

/** Large screens: one arch beside the list that opens on whichever room is being looked at. */
function Stage({ room, last }: { room: Room; last: string | null }) {
  const state = (id: string) => (id === room.id ? 'on' : id === last ? 'was' : 'off');
  return (
    <figure className="rates__stage">
      <div className="rates__frame">
        <div className="arch">
          {roomsByRate.map((r) => (
            <div className="arch__view" data-state={state(r.id)} key={r.id}>
              {isPictured(r) ? (
                <img
                  src={`/media/rooms/${r.id}-576.webp`}
                  width={576}
                  height={720}
                  alt={r.id === room.id ? `The ${r.name}` : ''}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <Shut />
              )}
            </div>
          ))}
        </div>
        <div className="rates__detail" aria-hidden="true" data-shut={isPictured(room) ? undefined : ''}>
          {roomsByRate.map((r) =>
            isPictured(r) ? (
              <img
                className="arch__view"
                data-state={state(r.id)}
                key={r.id}
                src={`/media/rooms/${r.id}-detail.webp`}
                width={360}
                height={450}
                alt=""
                loading="lazy"
                decoding="async"
              />
            ) : null,
          )}
        </div>
      </div>
      <figcaption className="rates__caption">
        <span className="rates__caption-name">
          <RoomName name={room.name} />
        </span>
        <span>{room.photo ? 'Photograph' : room.still ? '3D rendering' : 'Not pictured yet'}</span>
      </figcaption>
    </figure>
  );
}

/**
 * Every room and what it costs, straight after the tour and on its closing colour. Rooms the film
 * does not visit appear here too; one with no picture yet stands behind a shut arch. Each line's link pre-selects
 * it in the form.
 */
export function Rates() {
  const [shown, setShown] = useState<{ id: string | null; last: string | null }>({ id: FIRST, last: null });
  const intent = useRef(0);
  if (!roomsByRate.some((room) => room.rates.length > 0)) return null;

  const show = (id: string) => setShown((now) => (now.id === id ? now : { id, last: now.id }));
  const point = (id: string) => {
    window.clearTimeout(intent.current);
    intent.current = window.setTimeout(() => show(id), INTENT_MS);
  };
  const open = roomsByRate.find((room) => room.id === shown.id) ?? roomsByRate[0];

  return (
    <section id="rates" className="rates" aria-labelledby="rates-title">
      <Band />
      <div className="rates__inner">
        <div className="rates__head">
          <h2 id="rates-title" className="rates__title">
            Rooms and rates.
          </h2>
          <p className="rates__note">
            Prices are per night and include tax. <span className="rates__note-pictures">{PICTURES}</span>
          </p>
        </div>
        <Stage room={open} last={shown.last} />
        <ul className="rates__list">
          {roomsByRate.map((room) => (
            <li
              className="rates__room"
              key={room.id}
              data-open={room.id === open.id ? '' : undefined}
              onPointerEnter={() => point(room.id)}
              onPointerLeave={() => window.clearTimeout(intent.current)}
              onFocus={() => show(room.id)}
            >
              <div className="rates__thumb arch" aria-hidden="true">
                {isPictured(room) ? (
                  <img
                    src={`/media/rooms/${room.id}-288.webp`}
                    width={288}
                    height={360}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <Shut />
                )}
              </div>
              <h3 className="rates__name">
                <RoomName name={room.name} />
                {isPictured(room) ? null : <span className="rates__aside">Not pictured yet</span>}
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
