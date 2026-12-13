import { contact, formatPhone, hasContactDetails, isPreviewOnly, property } from '@/lib/property';
import { Arrow } from './Arrow';
import { MotionToggle } from './MotionToggle';

export function Closing() {
  const year = new Date().getFullYear();
  return (
    <footer className="closing" data-page-region>
      <div className="closing__inner">
        <img
          className="closing__g"
          src="/brand/optimized/logo-symbol-320.webp"
          srcSet="/brand/optimized/logo-symbol-160.webp 160w, /brand/optimized/logo-symbol-320.webp 320w"
          sizes="(max-width: 767px) 72px, 112px"
          width={320}
          height={320}
          alt=""
          loading="lazy"
          decoding="async"
        />
        <p className="display closing__title">
          {/* The display face sets W and w with a wide gap after them; these pull the next letter in. */}
          <span className="kern-w">W</span>e look for<span className="kern-w">w</span>ard to <span className="kern-w">w</span>elcoming you.
        </p>
        <p className="closing__action">
          <a className="btn btn--gold btn--large" href="#plan">
            Plan your stay
            <Arrow />
          </a>
        </p>

        {hasContactDetails ? (
          <address className="closing__contact">
            {contact.address || contact.city ? (
              <p>
                {[contact.address, contact.city, contact.region, property.country].filter(Boolean).join(', ')}
              </p>
            ) : null}
            {contact.phones.length ? (
              <p className="closing__phones">
                {contact.phones.map((phone) => (
                  <a key={phone} href={`tel:${phone}`}>
                    {formatPhone(phone)}
                  </a>
                ))}
              </p>
            ) : null}
            {contact.email ? (
              <p>
                <a href={`mailto:${contact.email}`}>{contact.email}</a>
              </p>
            ) : null}
          </address>
        ) : null}

        <div className="closing__foot">
          <nav aria-label="Footer">
            <ul>
              <li>
                <a href="#rooms">Rooms</a>
              </li>
              <li>
                <a href="#rates">Rates</a>
              </li>
              <li>
                <a href="#gate">The gate</a>
              </li>
              <li>
                <a href="#find">Find us</a>
              </li>
              <li>
                <a href="#plan">Plan your stay</a>
              </li>
              <li>
                <a href="#top">Back to top</a>
              </li>
            </ul>
          </nav>
          <MotionToggle className="motion-toggle--on-dark" />
          <p className="closing__legal">
            © {year} {property.name}, {property.country}.
            {isPreviewOnly ? ' Preview site: the enquiry form does not send yet.' : ''}
          </p>
          <p className="closing__legal">
            Aerial and evening views are digital renderings made from a photograph of the lodge. The walk through
            the rooms is a 3D rendering modelled on photographs of them.
          </p>
        </div>
      </div>
    </footer>
  );
}
