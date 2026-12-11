import { FaDownload } from "react-icons/fa";
import Section from "../ui/Section";
import Button from "../ui/Button";
import Reveal from "../shared/Reveal";
import { siteConfig } from "../../config/site.config";

const figures = [
  { value: "2", label: "NearEstate products" },
  { value: "34", label: "Tables in CRM migration" },
  { value: "24+", label: "CRM API modules in migration" },
  { value: "5+", label: "RealView360 integrations" },
];

const strengths = [
  {
    title: "Engineering foundation",
    desc: "B.Tech in Electronics & Communication Engineering, with a strong analytical background.",
  },
  {
    title: "End-to-end delivery",
    desc: "Production features built across React, Next.js, Express.js, and PostgreSQL.",
  },
  {
    title: "Security-minded",
    desc: "Found and fixed a production authentication bypass, tightening tenant isolation.",
  },
  {
    title: "Ships to production",
    desc: "Containerized services with Docker, deployed through CI/CD on GitHub Actions.",
  },
  {
    title: "Community leadership",
    desc: "Coordinated two blood donation camps (2024 and 2025) with the Students' Nation NGO.",
  },
];

export default function About() {
  return (
    <Section
      id="about"
      title="About"
      subtitle="From electronics engineering to building production web software."
    >
      <div className="grid gap-14 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
        <Reveal className="space-y-5 prose-body text-lg">
          <div className="flex items-center gap-5 sm:gap-6">
            <img
              src="/profile/pokuru-mohanendra.webp"
              alt={`${siteConfig.displayName}, ${siteConfig.title}`}
              width="800"
              height="800"
              loading="lazy"
              decoding="async"
              className="h-24 w-24 shrink-0 rounded-xl border border-line object-cover sm:h-32 sm:w-32"
            />
            <div>
              <p className="font-serif text-2xl text-ink sm:text-3xl">{siteConfig.displayName}</p>
              <p className="mt-1 text-sm text-ink-2">{siteConfig.title} · {siteConfig.location}</p>
            </div>
          </div>
          <p>
            I'm a full stack developer with production experience building real-estate SaaS
            applications. After building my full-stack foundation through personal projects, I
            joined NearEstate as a full-time Full Stack Developer in November 2025. I contribute
            to RealView360, a property discovery platform, and CRM.NearEstate, a multi-tenant CRM.
          </p>
          <p>
            My work spans frontend features, REST APIs, PostgreSQL, security, integrations, and
            deployment. I've contributed to a CRM migration across 34 tables and 24+ API modules,
            resolved an authentication bypass, and built features for property search, tours,
            billing, and messaging.
          </p>
          <p>
            I'm interested in Forward Deployed Engineering and practical AI: working closely with
            users to understand operational problems and build useful solutions.
          </p>

          <Button href={siteConfig.resumeUrl} download variant="line" className="mt-8">
            <FaDownload size={12} aria-hidden="true" /> Download Resume
          </Button>
        </Reveal>

        <div className="space-y-12">
          <Reveal>
            <h3 className="eyebrow mb-4">By the numbers</h3>
            <dl className="grid grid-cols-2 border-t border-l border-line">
              {figures.map((f) => (
                <div key={f.label} className="p-5 border-b border-r border-line">
                  <dd className="font-serif text-4xl text-accent">{f.value}</dd>
                  <dt className="mt-1 text-sm text-ink-3">{f.label}</dt>
                </div>
              ))}
            </dl>
          </Reveal>

          <Reveal>
            <h3 className="eyebrow mb-4">How I work</h3>
            <ul className="divide-y divide-line border-y border-line">
              {strengths.map((s) => (
                <li key={s.title} className="py-4">
                  <p className="font-medium text-ink">{s.title}</p>
                  <p className="text-sm text-ink-2 mt-0.5">{s.desc}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </Section>
  );
}
