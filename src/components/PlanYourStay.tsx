import { contact, formatPhone } from '@/lib/property';
import { EnquiryForm } from './EnquiryForm';

export function PlanYourStay() {
  return (
    <section id="plan" className="plan" aria-labelledby="plan-title">
      <div className="plan__night" aria-hidden="true">
        <img
          src="/media/stills/night-plan-1280.webp"
          srcSet="/media/stills/night-plan-640.webp 640w, /media/stills/night-plan-1280.webp 1280w, /media/stills/night-plan-1920.webp 1920w"
          sizes="100vw"
          width={1920}
          height={1080}
          alt=""
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className="plan__grid">
        <div className="plan__intro">
          <h2 id="plan-title" className="display plan__title">
            Your stay begins here.
          </h2>
          <p className="lede">Tell us your preferred dates, guest numbers and, if you like, a room.</p>
          {contact.phone ? (
            <p className="plan__call">
              Or call{' '}
              <a href={`tel:${contact.phone}`}>{formatPhone(contact.phone)}</a>
            </p>
          ) : null}
        </div>

        <div className="plan__form">
          <EnquiryForm />
        </div>
      </div>
    </section>
  );
}
