import {
  BadgeCheck,
  CarFront,
  ChevronRight,
  CircleCheck,
  Compass,
  Landmark,
  Leaf,
  MapPin,
  MountainSnow,
  Plus,
  Route,
  Search,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Reveal } from "@/components/reveal";
import { SearchForm } from "@/components/search-form";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { cities, popularRoutes } from "@/lib/demo-rides";
import { formatPrice, searchHref, todayInIndia } from "@/lib/search";

const routeStyles = {
  hills: { icon: MountainSnow, classes: "bg-green-100 text-green-800" },
  sun: { icon: Sun, classes: "bg-amber-100 text-amber-800" },
  landmark: { icon: Landmark, classes: "bg-rose-100 text-rose-800" },
};

const tripSteps = [
  {
    icon: Search,
    title: "Find your route",
    description:
      "Choose your departure city, destination and travel date. Compare seats on trips headed your way.",
  },
  {
    icon: CircleCheck,
    title: "Pick a ride",
    description:
      "Check the pickup point, available seats and the driver’s profile before choosing a trip.",
  },
  {
    icon: CarFront,
    title: "Hit the road together",
    description:
      "Meet at the agreed pickup spot and share the drive to your destination.",
  },
];

const benefits = [
  {
    icon: Wallet,
    title: "Share the cost",
    description:
      "Split the cost of a trip that’s already planned and see the per-seat fare upfront.",
  },
  {
    icon: Users,
    title: "Travel with company",
    description:
      "Make a long drive feel a little shorter with people heading the same way.",
  },
  {
    icon: Leaf,
    title: "Fill an empty seat",
    description: "Make better use of cars already travelling between cities.",
  },
];

const questions = [
  [
    "What is intercity carpooling?",
    "Drivers offer spare seats on journeys they’re already making between cities. Passengers share the journey and contribute to the travel cost.",
  ],
  [
    "Can I use ChalSaath for a ride within my city?",
    "ChalSaath is designed for journeys between cities. The demo includes select routes in Maharashtra, Karnataka, Delhi and Rajasthan.",
  ],
  [
    "How are seat fares shown?",
    "Fares are displayed in rupees per passenger. You can compare the fare alongside the departure time and pickup point. All fares in this preview are examples.",
  ],
  [
    "How do I offer seats on my drive?",
    "Open Publish a ride to preview the driver dashboard and see what details you’ll need. Publishing live rides and taking bookings are future features.",
  ],
  [
    "Can I book a seat from this preview?",
    "The search, ride details and dashboards use sample trips and profiles. You can explore the full interface using demo information.",
  ],
];

function SectionTitle({
  id,
  title,
  subtitle,
}: {
  id: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div>
      <h2
        id={id}
        className="font-display text-3xl font-extrabold tracking-[-0.055em] sm:text-[2.4rem]"
      >
        {title}
      </h2>
      <p className="mt-2 max-w-xl leading-relaxed text-muted-foreground">
        {subtitle}
      </p>
    </div>
  );
}

export default async function Home() {
  await connection();
  return (
    <>
      <section
        aria-labelledby="home-title"
        className="mx-auto max-w-7xl px-4 pt-5 sm:px-8 sm:pt-7"
      >
        <div className="relative isolate min-h-[25rem] overflow-hidden rounded-[1.75rem] bg-foreground sm:min-h-[28rem] lg:min-h-[29rem]">
          <Image
            src="/images/western-ghats-carpool.webp"
            alt=""
            fill
            preload
            sizes="(max-width: 640px) 100vw, (max-width: 1280px) 95vw, 1216px"
            className="object-cover object-[66%_center] sm:object-[center_47%]"
          />
          <div className="pointer-events-none absolute inset-0 bg-linear-to-r from-[#052718]/95 via-[#052718]/70 to-[#052718]/15 sm:from-[#052718]/90 sm:via-[#052718]/45 sm:to-transparent" />
          <div className="relative z-10 max-w-[41rem] px-6 pt-15 pb-14 text-white sm:px-12 sm:pt-19 lg:px-15 lg:pt-20">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-[#052718]/60 px-3 py-1.5 text-sm font-semibold text-green-100">
              <Route className="size-4 text-green-300" aria-hidden="true" />{" "}
              Intercity carpooling
            </p>
            <h1
              id="home-title"
              className="mt-4 text-[clamp(2.8rem,7vw,5.15rem)] leading-[0.99] font-extrabold tracking-[-0.075em]"
            >
              Safar bhi,
              <br />
              <span className="text-green-300">saath bhi.</span>
            </h1>
            <p className="mt-5 max-w-[23rem] text-base leading-relaxed text-green-50 sm:text-lg">
              Find a seat or share one on intercity trips across India.
            </p>
          </div>
        </div>
        <SearchForm
          today={todayInIndia()}
          className="relative z-20 mx-2 -mt-11 sm:mx-7 lg:mx-11"
        />
      </section>

      <section
        id="popular-routes"
        aria-labelledby="routes-title"
        className="mx-auto max-w-7xl px-4 pt-12 pb-15 sm:px-8 sm:pt-15 sm:pb-18"
      >
        <Reveal>
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <SectionTitle
              id="routes-title"
              title="Popular routes"
              subtitle="Explore intercity routes and sample fares."
            />
            <Link
              href="/search"
              className="rounded-sm px-1 py-2 text-sm font-bold text-primary-strong hover:underline"
            >
              Browse rides
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-3 md:gap-4">
            {popularRoutes.map((item) => {
              const { icon: Icon, classes } = routeStyles[item.landscape];
              const origin = cities.find(
                (city) => city.id === item.origin,
              )?.name;
              const destination = cities.find(
                (city) => city.id === item.destination,
              )?.name;
              return (
                <Link
                  key={item.origin}
                  href={searchHref({
                    origin_city_id: item.origin,
                    destination_city_id: item.destination,
                  })}
                  className="group flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-border bg-white p-4 transition-all hover:border-primary/70 hover:shadow-sm xl:p-5"
                >
                  <span
                    className={`grid size-11 shrink-0 place-items-center rounded-xl ${classes}`}
                  >
                    <Icon className="size-[1.15rem]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 basis-30">
                    <h3 className="flex flex-wrap items-center gap-x-1 text-base font-extrabold">
                      {origin}
                      <span className="sr-only"> to </span>
                      <ChevronRight
                        className="size-3.5 shrink-0 text-primary-strong"
                        aria-hidden="true"
                      />
                      {destination}
                    </h3>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Approx. {item.distance}
                    </p>
                  </div>
                  <span className="whitespace-nowrap text-sm text-muted-foreground">
                    from{" "}
                    <strong className="text-[1.04rem] text-primary-strong">
                      {formatPrice(item.price)}
                    </strong>
                  </span>
                </Link>
              );
            })}
          </div>
        </Reveal>
      </section>

      <section
        id="how-it-works"
        aria-labelledby="how-title"
        className="border-y border-border bg-white"
      >
        <Reveal className="mx-auto max-w-7xl px-4 py-16 sm:px-8 sm:py-21">
          <SectionTitle
            id="how-title"
            title="How it works"
            subtitle="From choosing a city to joining the drive."
          />
          <div className="mt-8 grid gap-7 sm:grid-cols-3">
            {tripSteps.map(({ icon: Icon, title, description }) => (
              <article key={title} className="border-t border-border pt-5">
                <Icon
                  className="mb-4 size-6 text-primary-strong"
                  aria-hidden="true"
                />
                <h3 className="text-xl font-extrabold">{title}</h3>
                <p className="mt-2 max-w-xs leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      <section
        id="safety"
        aria-labelledby="safety-title"
        className="mx-auto max-w-7xl px-4 py-15 sm:px-8 sm:py-22"
      >
        <Reveal className="grid gap-8 rounded-[1.75rem] bg-foreground p-6 text-white sm:p-10 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-13 lg:p-13">
          <div>
            <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-green-300/14 text-green-200">
              <ShieldCheck className="size-6" aria-hidden="true" />
            </div>
            <h2
              id="safety-title"
              className="text-3xl font-extrabold tracking-[-0.055em] sm:text-[2.4rem]"
            >
              Know your ride before you go.
            </h2>
            <p className="mt-3 max-w-md leading-relaxed text-green-50/85">
              Review the driver profile, vehicle and pickup point before making
              travel plans.
            </p>
          </div>
          <ul className="divide-y divide-green-100/20">
            {[
              {
                icon: BadgeCheck,
                title: "Driver identity status",
                text: "See how an identity check would appear on a driver profile.",
              },
              {
                icon: MapPin,
                title: "Clear pickup instructions",
                text: "Check the meeting point and departure time in the ride details.",
              },
              {
                icon: Compass,
                title: "Trip details to share",
                text: "Send the ride’s link to someone you trust before you leave.",
              },
            ].map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex items-start gap-3.5 py-3.5">
                <Icon
                  className="mt-0.5 size-5 shrink-0 text-green-300"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-display font-extrabold">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-green-50/85">
                    {text}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      <section
        aria-labelledby="benefits-title"
        className="mx-auto max-w-7xl px-4 pb-16 sm:px-8 sm:pb-21"
      >
        <Reveal>
          <SectionTitle
            id="benefits-title"
            title="Why share the drive?"
            subtitle="Good for passengers and drivers heading the same way."
          />
          <div className="mt-7 grid gap-4 sm:grid-cols-3">
            {benefits.map(({ icon: Icon, title, description }) => (
              <article
                key={title}
                className="rounded-2xl border border-border bg-white p-5 sm:p-6"
              >
                <Icon
                  className="mb-4 size-6 text-primary-strong"
                  aria-hidden="true"
                />
                <h3 className="text-lg font-extrabold">{title}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      <section
        id="faq"
        aria-labelledby="faq-title"
        className="border-y border-border bg-white"
      >
        <Reveal className="mx-auto grid max-w-7xl gap-5 px-4 py-14 sm:px-8 sm:py-18 lg:grid-cols-[1fr_1.45fr] lg:gap-10">
          <SectionTitle
            id="faq-title"
            title="Frequently asked questions"
            subtitle="What to know before your first shared ride."
          />
          <Accordion
            type="single"
            collapsible
            className="border-t border-border"
          >
            {questions.map(([question, answer], index) => (
              <AccordionItem key={question} value={`question-${index}`}>
                <AccordionTrigger>{question}</AccordionTrigger>
                <AccordionContent>{answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </section>

      <section
        aria-labelledby="publish-title"
        className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-5 px-4 py-12 sm:px-8 sm:py-14"
      >
        <div>
          <h2
            id="publish-title"
            className="text-2xl font-extrabold tracking-tight sm:text-3xl"
          >
            Driving somewhere?
          </h2>
          <p className="mt-2 text-muted-foreground">
            See how to offer your spare seats on ChalSaath.
          </p>
        </div>
        <Button asChild size="lg">
          <Link href="/dashboard/driver#publish">
            <Plus className="size-4" aria-hidden="true" />
            Publish a ride
          </Link>
        </Button>
      </section>
    </>
  );
}
