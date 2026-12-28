import { Copy } from "@/components/language";
import {
  BadgeCheck,
  CarFront,
  ChevronRight,
  CircleCheck,
  Compass,
  Leaf,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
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
import { readApi } from "@/lib/server-api";
import type { City, CityOption } from "@/lib/api-types";
type RouteCard = {
  origin: City;
  destination: City;
  departure_date: string;
  seats: number;
  price_minor: number;
};
import {
  formatDate,
  formatPrice,
  searchHref,
  todayInIndia,
} from "@/lib/search";

const suggestions = [
  {
    title: "Find a ride",
    href: "/search",
    image: "car",
    text: "Compare routes and seat prices.",
  },
  {
    title: "Publish a ride",
    href: "/dashboard/driver#publish",
    image: "wheel",
    text: "Share your drive and split costs.",
  },
  {
    title: "My trips",
    href: "/dashboard/passenger",
    image: "calendar",
    text: "See bookings and trip details.",
  },
];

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
    "Can I use HumSafar for a ride within my city?",
    "Search Indian cities to find intercity rides published by drivers.",
  ],
  [
    "How are seat fares shown?",
    "Fares are displayed in rupees per passenger. You can compare the fare alongside the departure time and pickup point. Route cards show the lowest available fare for the displayed date.",
  ],
  [
    "How do I offer seats on my drive?",
    "Open Publish a ride, sign in, complete driver verification and add your itinerary, vehicle and fare.",
  ],
  [
    "How do I book a seat?",
    "Choose a ride, reserve your seats and confirm from the passenger dashboard before the hold expires.",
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
        className="font-display text-3xl font-bold tracking-[-0.04em] sm:text-[2.4rem]"
      >
        <Copy text={title} />
      </h2>
      <p className="mt-2 max-w-xl leading-relaxed text-muted-foreground">
        <Copy text={subtitle} />
      </p>
    </div>
  );
}

export default async function Home() {
  await connection();
  const [inventory, catalog] = await Promise.all([
    readApi<{ items: RouteCard[] }>("routes").catch(() => null),
    readApi<{ items: CityOption[] }>("cities"),
  ]);
  return (
    <>
      <section
        aria-labelledby="home-title"
        className="mx-auto grid max-w-[1216px] items-center gap-8 px-5 pt-9 sm:px-8 lg:grid-cols-[.95fr_1.05fr] lg:gap-14 lg:pt-16"
      >
        <div className="min-w-0">
          <h1
            id="home-title"
            className="text-[clamp(2.1rem,4.1vw,3.25rem)] leading-[1.09] font-bold tracking-[-.045em]"
          >
            <Copy text="Ride between cities" />
          </h1>
          <SearchForm
            cities={catalog.items}
            today={todayInIndia()}
            className="hs-hero-search mt-8 max-w-[26rem]"
          />
        </div>
        <div className="relative aspect-[16/9] overflow-hidden rounded-xl lg:aspect-[1.17]">
          <Image
            src="/images/western-ghats-carpool.webp"
            alt=""
            fill
            preload
            sizes="(max-width: 1023px) 94vw, 580px"
            className="object-cover object-right"
          />
        </div>
      </section>
      <section
        aria-labelledby="suggestions-title"
        className="mx-auto max-w-[1216px] px-5 pt-12 sm:px-8 lg:pt-20"
      >
        <h2
          id="suggestions-title"
          className="mb-6 text-3xl font-bold tracking-[-.04em] sm:text-4xl"
        >
          <Copy text="Suggestions" />
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {suggestions.map(({ title, href, image, text }) => (
            <Link
              key={title}
              href={href}
              className="group flex items-center justify-between gap-2 rounded-xl bg-muted p-4 transition-colors hover:bg-border"
            >
              <div className="flex h-full flex-col items-start">
                <h3 className="font-semibold tracking-normal">
                  <Copy text={title} />
                </h3>
                <p className="mt-2 mb-4 text-[.8125rem] leading-5">
                  <Copy text={text} />
                </p>
                <span className="mt-auto rounded-full bg-card px-3 py-2 text-sm font-medium">
                  <Copy text="Details" />
                </span>
              </div>
              <Image
                alt=""
                width={108}
                height={108}
                src={`/images/${image}.svg`}
                className="w-[32%] max-w-28 shrink-0 motion-safe:transition-transform motion-safe:group-hover:scale-105"
              />
            </Link>
          ))}
        </div>
      </section>
      {inventory && !inventory.items.length ? (
        <section
          id="popular-routes"
          className="mx-auto flex max-w-[1216px] flex-wrap items-center justify-between gap-3 px-5 pt-14 sm:px-8"
        >
          <div>
            <h2 className="text-2xl font-bold">
              <Copy text="Upcoming routes" />
            </h2>
            <p className="mt-2 text-muted-foreground">
              <Copy text="No seats available yet." />
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/dashboard/driver#publish">
              <Copy text="Offer a ride" />
            </Link>
          </Button>
        </section>
      ) : (
        <section
          id="popular-routes"
          aria-labelledby="routes-title"
          className="mx-auto max-w-[1216px] px-5 pt-12 pb-15 sm:px-8 sm:pt-15 sm:pb-18"
        >
          <Reveal>
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <SectionTitle
                id="routes-title"
                title="Upcoming routes"
                subtitle="Available seats and fares for the dates shown."
              />
              <Link
                href="/search"
                className="rounded-sm px-1 py-2 text-sm font-bold text-primary-strong hover:underline"
              >
                <Copy text={"Browse rides"} />
              </Link>
            </div>
            <div className="grid gap-3 md:grid-cols-3 md:gap-4">
              {!inventory ? (
                <p role="alert">
                  <Copy text={"Routes are temporarily unavailable."} />{" "}
                  <Link className="underline" href="/search">
                    <Copy text={"Browse rides"} />
                  </Link>
                </p>
              ) : null}
              {inventory?.items.map((item) => {
                const origin = item.origin.name,
                  destination = item.destination.name;
                return (
                  <Link
                    key={item.origin.id + item.destination.id}
                    href={searchHref({
                      origin_city_id: item.origin.id,
                      departure_date: item.departure_date,
                      destination_city_id: item.destination.id,
                    })}
                    className="group flex min-w-0 flex-wrap items-center gap-3 rounded-xl bg-muted p-4 transition-all hover:border-primary/70 hover:shadow-sm xl:p-5"
                  >
                    <div className="min-w-0 flex-1 basis-30">
                      <h3 className="flex flex-wrap items-center gap-x-1 text-base font-extrabold">
                        {origin}
                        <span className="sr-only">
                          {" "}
                          <Copy text={"to"} />{" "}
                        </span>
                        <ChevronRight
                          className="size-3.5 shrink-0 text-primary-strong"
                          aria-hidden="true"
                        />
                        {destination}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatDate(item.departure_date + "T00:00:00+05:30")}{" "}
                        &middot; {item.seats}{" "}
                        <Copy text={item.seats === 1 ? "seat" : "seats"} />
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-sm text-muted-foreground">
                      <Copy text={"from"} />{" "}
                      <strong className="text-[1.04rem] text-primary-strong">
                        {formatPrice(item.price_minor)}
                      </strong>
                    </span>
                  </Link>
                );
              })}
            </div>
          </Reveal>
        </section>
      )}
      <section
        id="how-it-works"
        aria-labelledby="how-title"
        className="bg-card"
      >
        <Reveal className="mx-auto max-w-[1216px] px-5 py-16 sm:px-8 sm:py-21">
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
                <h3 className="text-xl font-extrabold">
                  <Copy text={title} />
                </h3>
                <p className="mt-2 max-w-xs leading-relaxed text-muted-foreground">
                  <Copy text={description} />
                </p>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      <section
        id="safety"
        aria-labelledby="safety-title"
        className="mx-auto max-w-[1216px] px-5 py-15 sm:px-8 sm:py-22"
      >
        <Reveal className="grid gap-8 rounded-xl bg-foreground p-6 text-white sm:p-10 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-13 lg:p-13">
          <div>
            <div className="mb-5 grid size-12 place-items-center rounded-2xl bg-green-300/14 text-green-200">
              <ShieldCheck className="size-6" aria-hidden="true" />
            </div>
            <h2
              id="safety-title"
              className="text-3xl font-bold tracking-[-0.04em] sm:text-[2.4rem]"
            >
              <Copy text={"Know your ride before you go."} />
            </h2>
            <p className="mt-3 max-w-md leading-relaxed text-green-50/85">
              <Copy
                text={
                  "Review the driver profile, vehicle and pickup point before making travel plans."
                }
              />
            </p>
          </div>
          <ul className="divide-y divide-green-100/20">
            {[
              {
                icon: BadgeCheck,
                title: "Driver identity status",
                text: "Look for the verification badge beside the driver's name.",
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
                  <h3 className="font-display font-extrabold">
                    <Copy text={title} />
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-green-50/85">
                    <Copy text={text} />
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Reveal>
      </section>

      <section
        aria-labelledby="benefits-title"
        className="mx-auto max-w-[1216px] px-5 pb-16 sm:px-8 sm:pb-21"
      >
        <Reveal>
          <SectionTitle
            id="benefits-title"
            title="Why share the drive?"
            subtitle="Good for passengers and drivers heading the same way."
          />
          <div className="mt-7 grid gap-4 sm:grid-cols-3">
            {benefits.map(({ icon: Icon, title, description }) => (
              <article key={title} className="rounded-xl bg-muted p-5 sm:p-6">
                <Icon
                  className="mb-4 size-6 text-primary-strong"
                  aria-hidden="true"
                />
                <h3 className="text-lg font-extrabold">
                  <Copy text={title} />
                </h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">
                  <Copy text={description} />
                </p>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      <section id="faq" aria-labelledby="faq-title" className="bg-card">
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
                <AccordionTrigger>
                  <Copy text={question} />
                </AccordionTrigger>
                <AccordionContent>
                  <Copy text={answer} />
                </AccordionContent>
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
            <Copy text={"Driving somewhere?"} />
          </h2>
          <p className="mt-2 text-muted-foreground">
            <Copy text={"See how to offer your spare seats on HumSafar."} />
          </p>
        </div>
        <Button asChild size="lg">
          <Link href="/dashboard/driver#publish">
            <Plus className="size-4" aria-hidden="true" />
            <Copy text={"Publish a ride"} />
          </Link>
        </Button>
      </section>
    </>
  );
}
