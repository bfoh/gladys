import { EnquiryForm } from './EnquiryForm';

export function PlanYourStay() {
  return (
    <section id="plan" className="plan" aria-labelledby="plan-title">
      <div className="plan__night" aria-hidden="true">
        <img
          src="/media/stills/night-1280.webp"
          srcSet="/media/stills/night-640.webp 640w, /media/stills/night-1280.webp 1280w, /media/stills/night-1920.webp 1920w"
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
        </div>

        <div className="plan__ribbon" data-ribbon-slot="enquiry" aria-hidden="true">
          <img
            className="ribbon-fallback"
            src="/brand/optimized/logo-symbol-320.webp"
            width={320}
            height={320}
            alt=""
            loading="lazy"
            decoding="async"
          />
        </div>

        <div className="plan__form">
          <EnquiryForm />
        </div>
      </div>
    </section>
  );
}
