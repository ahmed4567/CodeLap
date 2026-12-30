//import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { use } from "react";
import Image from "next/image";
import { Users, Presentation, Clock3, Heart, Waves, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { JsonLd } from "@/components/seo/json-ld";
import { organizationJsonLd, siteUrl, websiteJsonLd } from "@/lib/seo";

export default function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = use(params);
  setRequestLocale(locale);

  // const t = useTranslations("Home");

  return (
    <main className="min-h-screen bg-[#ffe1db] p-3 sm:p-6 lg:p-10">
      {/* Structured data (P7-03): Organization + WebSite entities, rendered in
          the locale the crawler fetches. */}
      <JsonLd data={organizationJsonLd(siteUrl())} />
      <JsonLd data={websiteJsonLd(siteUrl(), locale)} />
      <div className="mx-auto min-h-[850px] max-w-[1440px] bg-[#faf8ef] px-6 py-8 sm:px-10 lg:px-16">
        {/* HERO */}
        <section className="grid items-center gap-10 pt-16 pb-16 lg:grid-cols-[1.1fr_1fr_0.65fr] lg:gap-5 lg:pt-20">
          {/* LEFT CONTENT */}
          <div className="z-10">
            <h1 className="max-w-xl text-5xl leading-[1.08] font-extrabold tracking-[-2.5px] text-[#17143f] sm:text-6xl lg:text-[72px]">
              Edura Online
              <br />
              Courses
            </h1>

            <p className="mt-6 max-w-sm text-base leading-7 text-gray-700">
              Advance your career with more than 5,000 courses &amp; Professional Certificates
            </p>

            <Button className="mt-8 rounded-full bg-[#17143f] px-9 py-7 text-base text-white hover:bg-[#2925df]">
              Join for Free
            </Button>

            {/* EXPERTS */}
            <div className="mt-24 flex items-center gap-3">
              <div className="flex -space-x-3">
                {["#8cc9ed", "#f5bd87", "#e7b8c8"].map((color, i) => (
                  <div
                    key={i}
                    className="flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white text-sm font-bold text-white"
                    style={{ backgroundColor: color }}
                  >
                    {["S", "A", "M"][i]}
                  </div>
                ))}
                <div className="flex h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-[#2925df] text-xs font-bold text-white">
                  20+
                </div>
              </div>
              <span className="text-sm font-semibold text-gray-800">Experts worldwide</span>
            </div>
          </div>

          {/* CENTER IMAGE */}
          <div className="relative mx-auto flex h-[500px] w-full max-w-[420px] items-end justify-center">
            {/* Yellow background */}
            <div className="absolute bottom-0 h-[88%] w-[90%] rounded-t-[190px] bg-[#ffe98e]" />

            {/* Main student image */}
            <div className="relative z-10 h-[95%] w-full">
              <Image
                src="/images/edura-student.svg"
                alt="Illustration of a student carrying books and a backpack"
                fill
                priority
                unoptimized
                className="object-contain object-bottom"
                sizes="(max-width: 768px) 100vw, 420px"
              />
            </div>

            {/* Floating heart */}
            <div className="absolute top-8 -left-1 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-[#f07851] text-white shadow-sm">
              <Heart size={22} fill="white" />
            </div>

            {/* Decorative waves */}
            <div className="absolute top-12 -right-5 z-20 text-[#49b58d]">
              <Waves size={45} />
            </div>

            {/* Play decoration */}
            <div className="absolute -bottom-2 -left-5 z-20 flex h-16 w-16 items-center justify-center rounded-full bg-[#b47ce9] text-[#17143f]">
              <Play size={24} fill="currentColor" />
            </div>
          </div>

          {/* RIGHT SUCCESS CARD */}
          <div className="mx-auto w-full max-w-[220px] lg:ml-auto">
            <div className="relative mb-8 h-[170px] w-full overflow-hidden rounded-t-[100px] bg-[#91d1e9]">
              <Image
                src="/images/edura-success.svg"
                alt="Illustration of a successful learner giving a thumbs up"
                fill
                unoptimized
                className="object-contain object-bottom"
                sizes="220px"
              />
            </div>

            <h2 className="text-5xl font-extrabold tracking-tight text-[#17143f]">99%</h2>

            <p className="mt-2 text-sm leading-5 text-gray-700">
              Students success from our online courses.
            </p>
          </div>
        </section>

        {/* STATISTICS */}
        <section className="grid grid-cols-1 gap-10 pt-12 pb-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8">
          <div className="flex items-center gap-8">
            <div className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-xl bg-[#b88be8] text-white">
              <Users size={38} strokeWidth={1.7} />
            </div>
            <div>
              <h3 className="text-2xl font-extrabold text-[#17143f]">150+</h3>
              <p className="mt-1 text-sm text-gray-700">From the worlds best</p>
            </div>
          </div>

          <div className="flex items-center gap-8">
            <div className="flex h-21 w-21 shrink-0 items-center justify-center rounded-xl bg-[#8bd1e9] text-white">
              <Presentation size={38} strokeWidth={1.7} />
            </div>
            <div>
              <h3 className="text-2xl font-extrabold text-[#17143f]">20 lessons</h3>
              <p className="mt-1 text-sm text-gray-700">Average per class</p>
            </div>
          </div>

          <div className="flex items-center gap-8">
            <div className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-xl bg-[#f2d65e] text-white">
              <Clock3 size={38} strokeWidth={1.7} />
            </div>
            <div>
              <h3 className="text-2xl font-extrabold text-[#17143f]">10 minutes</h3>
              <p className="mt-1 text-sm text-gray-700">Average per lesson</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
