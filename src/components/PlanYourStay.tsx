import { isPreviewOnly } from '@/lib/property';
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
      <p className="plan__over" aria-hidden="true">
        <span className="eyebrow">08 · Your stay</span>
      </p>
      <div className="plan__grid">
        <div className="plan__intro">
          <h2 id="plan-title" className="display plan__title">
            Your stay begins here.
          </h2>
          <p className="lede">Tell us your preferred dates, guest numbers and, if you like, a room.</p>
          {/* Wide screens only, where it replaces the copy under the submit button (same wording as EnquiryForm). */}
          <p className="plan__note">
            {isPreviewOnly
              ? 'Preview site: reviewing your enquiry does not send it. Dates are a request, not live availability.'
              : 'Dates are a request, not live availability. Nothing is booked or charged here.'}
          </p>
        </div>

        <div className="plan__form">
          <EnquiryForm />
        </div>
      </div>
    </section>
  );
}
