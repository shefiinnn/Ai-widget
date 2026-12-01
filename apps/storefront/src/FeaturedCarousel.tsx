import { useEffect, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowDown, ArrowLeft, ArrowRight } from "lucide-react";
import "./featured.css";

const features = [
  {
    id: "studio",
    first: "Studio",
    last: "One",
    category: "Headphones",
    type: "Wireless over-ear headphones",
    finish: "Graphite",
    copy: "Soft ear cushions, USB-C charging, and up to 32 hours of listening.",
  },
  {
    id: "open-loop",
    first: "Open",
    last: "Loop",
    category: "Earbuds",
    type: "Wireless open-ear earbuds",
    finish: "Cream",
    copy: "An open fit lets you hear your surroundings on walks and commutes.",
  },
  {
    id: "field-column",
    first: "Field",
    last: "Column",
    category: "Speakers",
    type: "Portable Bluetooth speaker",
    finish: "Forest",
    copy: "Wraparound sound and up to 14 hours of playback away from an outlet.",
  },
] as const;

const options = {
  loop: true,
  breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
};

export function FeaturedCarousel({
  onBrowse,
}: {
  onBrowse: (category: string) => void;
}) {
  const [viewport, embla] = useEmblaCarousel(options);
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (!embla) return;
    const update = () => setCurrent(embla.selectedScrollSnap());
    update();
    embla.on("select", update).on("reInit", update);
    return () => {
      embla.off("select", update).off("reInit", update);
    };
  }, [embla]);

  return (
    <section
      className="featured"
      aria-roledescription="carousel"
      aria-label="Featured audio"
    >
      <h1 className="sr-only">Featured audio</h1>
      <div className="featureViewport" ref={viewport}>
        <div className="featureTrack">
          {features.map((feature, index) => (
            <article
              key={feature.id}
              className={`featureSlide featureSlide--${feature.id}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${features.length}`}
              inert={current !== index}
            >
              <div className="featureCopy">
                <p className="featureType">{feature.type}</p>
                <h2>
                  {feature.first} <em>{feature.last}</em>
                </h2>
                <p className="featureDescription">{feature.copy}</p>
                <a
                  className="pill"
                  href="#collection"
                  onClick={() => onBrowse(feature.category)}
                >
                  Browse {feature.category.toLowerCase()}{" "}
                  <ArrowDown size={16} aria-hidden="true" />
                </a>
              </div>
              <figure className="featureMedia">
                <img
                  src={`/photos/${feature.id}.jpg`}
                  alt={`${feature.first} ${feature.last} in ${feature.finish}`}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  loading={index === 0 ? "eager" : "lazy"}
                />
                <figcaption>{feature.finish}</figcaption>
              </figure>
            </article>
          ))}
        </div>
      </div>
      <div className="featureControls">
        <div
          className="featureSelect"
          role="group"
          aria-label="Choose a featured category"
        >
          {features.map((feature, index) => (
            <button
              type="button"
              key={feature.id}
              aria-current={current === index ? "true" : undefined}
              onClick={() => embla?.scrollTo(index)}
            >
              {feature.category}
            </button>
          ))}
        </div>
        <div
          className="featureArrows"
          role="group"
          aria-label="Carousel navigation"
        >
          <button
            type="button"
            className="iconButton"
            aria-label="Previous slide"
            onClick={() => embla?.scrollPrev()}
          >
            <ArrowLeft size={19} />
          </button>
          <button
            type="button"
            className="iconButton"
            aria-label="Next slide"
            onClick={() => embla?.scrollNext()}
          >
            <ArrowRight size={19} />
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {features[current].first} {features[current].last}, slide {current + 1}{" "}
        of {features.length}
      </p>
    </section>
  );
}
