/**
 * Demo catalog content for development and staging demos (task P2-06).
 *
 * `prisma/seed.ts` turns this data into database rows using deterministic ids
 * (`demo-course-<slug>`, `demo-<slug>-s<N>`, `demo-<slug>-s<N>-l<M>`,
 * `demo-<slug>-s<N>-l<M>-r<K>`) so seeding is idempotent: re-running
 * `npm run db:seed` refreshes content in place and removes rows that are no
 * longer part of the demo set.
 *
 * Video lessons point at Google's public sample videos and external lessons
 * link to stable public documentation. Everything here is placeholder
 * content, not real courseware.
 */

export const DEMO_ID_PREFIX = "demo-";

export type DemoCourseLevel = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
export type DemoPricingModel = "FREE" | "PREMIUM" | "SUBSCRIPTION";
export type DemoPublicationStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type DemoLessonType = "VIDEO" | "TEXT" | "RESOURCE" | "EXTERNAL";
export type DemoResourceKind = "DOWNLOAD" | "LINK";

export interface DemoResource {
  title: string;
  url: string;
  kind: DemoResourceKind;
}

export interface DemoLesson {
  /** 1-based position inside the section (used as `orderIndex`). */
  order: number;
  title: string;
  type: DemoLessonType;
  /** Markdown body for TEXT lessons. */
  content?: string;
  /** Required for VIDEO lessons. */
  videoUrl?: string;
  /** Required for EXTERNAL lessons. */
  externalUrl?: string;
  durationMinutes: number;
  isMandatory?: boolean;
  isPreview?: boolean;
  resources?: DemoResource[];
}

export interface DemoSection {
  /** 1-based position inside the course (used as `orderIndex`). */
  order: number;
  title: string;
  lessons: DemoLesson[];
}

export interface DemoCourse {
  slug: string;
  title: string;
  shortDescription: string;
  description: string;
  /** What students will be able to do after the course (course page). */
  objectives?: string[];
  /** Knowledge students are expected to have before starting. */
  prerequisites?: string[];
  categorySlug: string;
  instructorName: string;
  instructorBio?: string;
  level: DemoCourseLevel;
  language: "en" | "ar";
  pricingModel: DemoPricingModel;
  price?: number;
  currency?: string;
  status: DemoPublicationStatus;
  sections: DemoSection[];
}

export interface DemoCategory {
  slug: string;
  name: string;
  description: string;
  isFeatured: boolean;
  orderIndex: number;
}

const SAMPLE_VIDEOS = {
  blazes: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
  joyrides:
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
  escapes: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
  fun: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
  meltdowns:
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
} as const;

export const demoCategories: DemoCategory[] = [
  {
    slug: "programming",
    name: "Programming",
    description: "Web, mobile, and general-purpose programming courses.",
    isFeatured: true,
    orderIndex: 0,
  },
  {
    slug: "business",
    name: "Business",
    description: "Finance, strategy, and entrepreneurship fundamentals.",
    isFeatured: true,
    orderIndex: 1,
  },
  {
    slug: "design",
    name: "Design",
    description: "UI/UX, graphic design, and product design skills.",
    isFeatured: true,
    orderIndex: 2,
  },
  {
    slug: "marketing",
    name: "Marketing",
    description: "Digital marketing, SEO, and growth skills.",
    isFeatured: false,
    orderIndex: 3,
  },
  {
    slug: "technology",
    name: "Technology",
    description: "Cloud, DevOps, and infrastructure topics.",
    isFeatured: false,
    orderIndex: 4,
  },
  {
    slug: "personal-development",
    name: "Personal Development",
    description: "Productivity, communication, and career growth.",
    isFeatured: false,
    orderIndex: 5,
  },
  {
    slug: "languages",
    name: "Languages",
    description: "Language learning for study and work.",
    isFeatured: false,
    orderIndex: 6,
  },
  {
    slug: "data-science",
    name: "Data Science",
    description: "Data analysis, machine learning, and visualization.",
    isFeatured: true,
    orderIndex: 7,
  },
];

export const demoCourses: DemoCourse[] = [
  {
    slug: "web-development",
    title: "Complete Web Development Bootcamp",
    shortDescription:
      "Go from zero to a first portfolio site with HTML, CSS, and a practical project.",
    description:
      "A hands-on introduction to building for the web. You will set up a modern development environment, understand how the web works, write semantic HTML, style it with modern CSS (Flexbox and Grid), and ship a small portfolio project by the end of the course.",
    categorySlug: "programming",
    instructorName: "Sarah Chen",
    instructorBio:
      "Frontend engineer and mentor with a decade of experience shipping web products.",
    level: "BEGINNER",
    language: "en",
    objectives: [
      "Set up and use a modern web development environment",
      "Write semantic, accessible HTML pages from scratch",
      "Build responsive layouts with Flexbox and CSS Grid",
      "Ship a small portfolio project to the web",
    ],
    prerequisites: ["Basic computer literacy — no prior coding experience needed"],
    pricingModel: "FREE",
    status: "PUBLISHED",
    sections: [
      {
        order: 1,
        title: "Introduction",
        lessons: [
          {
            order: 1,
            title: "Welcome",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.blazes,
            durationMinutes: 8,
            isPreview: true,
          },
          {
            order: 2,
            title: "Development Environment",
            type: "TEXT",
            content:
              "Let's set up the tools you need: a modern browser, a code editor, and Node.js. We install each one, verify the versions from the terminal, and create a workspace folder for the course.",
            durationMinutes: 12,
            resources: [
              {
                title: "Editor and Node.js downloads",
                url: "https://developer.mozilla.org/en-US/docs/Learn/Getting_started_with_the_web",
                kind: "LINK",
              },
            ],
          },
          {
            order: 3,
            title: "Understanding the Web",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.joyrides,
            durationMinutes: 14,
          },
        ],
      },
      {
        order: 2,
        title: "HTML Fundamentals",
        lessons: [
          {
            order: 1,
            title: "HTML Basics",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.escapes,
            durationMinutes: 15,
          },
          {
            order: 2,
            title: "Semantic Elements",
            type: "TEXT",
            content:
              "Semantic HTML describes the meaning of content: headers, navigation, main, article, and footer. Using the right elements gives you accessibility, better SEO, and easier styling for free.",
            durationMinutes: 10,
          },
          {
            order: 3,
            title: "Forms and Inputs",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.fun,
            durationMinutes: 13,
          },
        ],
      },
      {
        order: 3,
        title: "CSS Fundamentals",
        lessons: [
          {
            order: 1,
            title: "CSS Introduction",
            type: "TEXT",
            content:
              "CSS describes presentation: colors, spacing, typography, and layout. We start with selectors and the cascade, the two ideas behind every style rule you will ever write.",
            durationMinutes: 11,
          },
          {
            order: 2,
            title: "Flexbox",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.meltdowns,
            durationMinutes: 16,
          },
          {
            order: 3,
            title: "CSS Grid",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.blazes,
            durationMinutes: 16,
          },
        ],
      },
      {
        order: 4,
        title: "Practical Project",
        lessons: [
          {
            order: 1,
            title: "Project Setup",
            type: "TEXT",
            content:
              "Time to build. We create the portfolio page structure, sketch the sections on paper first, and turn the sketch into semantic HTML.",
            durationMinutes: 12,
          },
          {
            order: 2,
            title: "Development",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.joyrides,
            durationMinutes: 18,
          },
          {
            order: 3,
            title: "Final Submission",
            type: "RESOURCE",
            content: "Checklist for submitting your portfolio project for review.",
            durationMinutes: 5,
            isMandatory: true,
            resources: [
              {
                title: "Project submission checklist",
                url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
                kind: "DOWNLOAD",
              },
              {
                title: "MDN — how the web works",
                url: "https://developer.mozilla.org/en-US/docs/Learn/Getting_started_with_the_web",
                kind: "LINK",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "ui-ux-design",
    title: "UI/UX Design Fundamentals",
    shortDescription:
      "Learn design thinking, visual hierarchy, and prototyping by rebuilding real interfaces.",
    description:
      "A practical introduction to product design. You will learn the design thinking process, how to make typography and color decisions that scale, and how to prototype and test flows in Figma before writing a single line of code.",
    categorySlug: "design",
    instructorName: "Maya Hassan",
    instructorBio: "Product designer who has led design teams at two startups.",
    level: "BEGINNER",
    language: "en",
    objectives: [
      "Run the design thinking process from problem to prototype",
      "Apply visual hierarchy, typography, and color to real interfaces",
      "Prototype and test a flow in Figma",
      "Give and receive structured design critique",
    ],
    prerequisites: ["No design background required — curiosity and a Figma free account"],
    pricingModel: "PREMIUM",
    price: 49,
    currency: "USD",
    status: "PUBLISHED",
    sections: [
      {
        order: 1,
        title: "Design Thinking",
        lessons: [
          {
            order: 1,
            title: "The Design Thinking Process",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.fun,
            durationMinutes: 14,
            isPreview: true,
          },
          {
            order: 2,
            title: "Empathize and Define",
            type: "TEXT",
            content:
              "Good design starts with understanding people. We practice writing user statements from interviews and turn vague complaints into definable problems worth solving.",
            durationMinutes: 12,
          },
          {
            order: 3,
            title: "Ideation Techniques",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.escapes,
            durationMinutes: 11,
          },
        ],
      },
      {
        order: 2,
        title: "Color and Typography",
        lessons: [
          {
            order: 1,
            title: "Type Scales That Work",
            type: "TEXT",
            content:
              "A type scale is a small set of sizes used consistently. We build one from a base size and a ratio, then apply it to headings and body text and see why it beats choosing sizes by feel.",
            durationMinutes: 13,
          },
          {
            order: 2,
            title: "Color Systems and Contrast",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.meltdowns,
            durationMinutes: 15,
          },
        ],
      },
      {
        order: 3,
        title: "Prototyping",
        lessons: [
          {
            order: 1,
            title: "Figma Basics",
            type: "EXTERNAL",
            externalUrl: "https://www.figma.com/resource-learning/",
            content: "Figma's official learning resources — start with the basics track.",
            durationMinutes: 10,
          },
          {
            order: 2,
            title: "From Wireframe to Prototype",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.blazes,
            durationMinutes: 17,
            resources: [
              {
                title: "Wireframe starter kit",
                url: "https://www.figma.com/resource-learning/",
                kind: "LINK",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "digital-marketing",
    title: "Digital Marketing Mastery",
    shortDescription:
      "Plan campaigns, read analytics, and grow organic and paid channels together.",
    description:
      "A strategy-first marketing course: build a measurement plan, run social campaigns, and invest in SEO and content that compounds. Includes templates for planning and reporting.",
    categorySlug: "marketing",
    instructorName: "Omar Khalid",
    instructorBio: "Growth marketer managing seven-figure ad budgets.",
    level: "INTERMEDIATE",
    language: "en",
    objectives: [
      "Build a marketing measurement plan that ties spend to outcomes",
      "Plan and launch social campaigns across organic and paid channels",
      "Invest in SEO and content that compounds over time",
      "Report results to stakeholders with confidence",
    ],
    prerequisites: ["Familiarity with social media platforms as a user"],
    pricingModel: "SUBSCRIPTION",
    status: "PUBLISHED",
    sections: [
      {
        order: 1,
        title: "Strategy and Analytics",
        lessons: [
          {
            order: 1,
            title: "Building a Measurement Plan",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.escapes,
            durationMinutes: 15,
            isPreview: true,
          },
          {
            order: 2,
            title: "Key Metrics That Matter",
            type: "TEXT",
            content:
              "Not every number deserves a dashboard. We separate vanity metrics from decision metrics and define one North Star metric for a sample product.",
            durationMinutes: 12,
          },
        ],
      },
      {
        order: 2,
        title: "Social Media Campaigns",
        lessons: [
          {
            order: 1,
            title: "Planning a Campaign",
            type: "TEXT",
            content:
              "A campaign is a goal, an audience, a message, and a budget. We fill in a one-page campaign brief that any team can execute against.",
            durationMinutes: 14,
          },
          {
            order: 2,
            title: "Creative Testing",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.joyrides,
            durationMinutes: 16,
          },
        ],
      },
      {
        order: 3,
        title: "SEO and Content",
        lessons: [
          {
            order: 1,
            title: "Keyword Research Basics",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.fun,
            durationMinutes: 13,
          },
          {
            order: 2,
            title: "Content That Ranks",
            type: "TEXT",
            content:
              "Search engines reward content that satisfies intent. We map three kinds of intent to three article formats and outline a piece for each.",
            durationMinutes: 15,
          },
          {
            order: 3,
            title: "Link Building Ethically",
            type: "RESOURCE",
            content: "Outreach templates and tracking sheet for link building.",
            durationMinutes: 9,
            resources: [
              {
                title: "SEO starter guide",
                url: "https://developer.mozilla.org/en-US/docs/Learn/CSS/First_steps",
                kind: "LINK",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "python-data-science",
    title: "Python for Data Science",
    shortDescription:
      "Python essentials, pandas workflows, and a first analysis project with real data.",
    description:
      "A guided path into data work with Python: language fundamentals, the pandas analysis workflow, visualization basics, and a mini project where you analyze a real dataset end to end.",
    categorySlug: "data-science",
    instructorName: "Laila Mostafa",
    instructorBio: "Data scientist and course author focused on applied analysis.",
    level: "INTERMEDIATE",
    language: "en",
    objectives: [
      "Write clean, idiomatic Python for data work",
      "Run the pandas analysis workflow on real datasets",
      "Create clear visualizations that answer a question",
      "Complete a first end-to-end analysis project",
    ],
    prerequisites: ["Comfortable with spreadsheets and basic statistics"],
    pricingModel: "PREMIUM",
    price: 59,
    currency: "USD",
    status: "PUBLISHED",
    sections: [
      {
        order: 1,
        title: "Python Essentials",
        lessons: [
          {
            order: 1,
            title: "Python Crash Course",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.meltdowns,
            durationMinutes: 18,
            isPreview: true,
          },
          {
            order: 2,
            title: "Working with Notebooks",
            type: "TEXT",
            content:
              "Notebooks mix code, output, and notes in one document. We cover cells, kernel state, and the habits that keep notebooks reproducible.",
            durationMinutes: 12,
          },
        ],
      },
      {
        order: 2,
        title: "Pandas and Visualization",
        lessons: [
          {
            order: 1,
            title: "The pandas Workflow",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.blazes,
            durationMinutes: 20,
          },
          {
            order: 2,
            title: "Your First Plots",
            type: "TEXT",
            content:
              "A good plot answers one question. We pick chart types for three common questions — comparison, distribution, and relationship — and render each with pandas.",
            durationMinutes: 14,
          },
          {
            order: 3,
            title: "Pandas Getting Started Guide",
            type: "EXTERNAL",
            externalUrl: "https://pandas.pydata.org/docs/getting_started/index.html",
            content: "Official pandas getting-started track for deeper practice.",
            durationMinutes: 10,
          },
        ],
      },
      {
        order: 3,
        title: "Mini Project",
        lessons: [
          {
            order: 1,
            title: "Project Brief",
            type: "TEXT",
            content:
              "Your brief: explore a dataset of your choice, ask three questions, and answer them with plots and two sentences of interpretation each.",
            durationMinutes: 8,
          },
          {
            order: 2,
            title: "Walkthrough",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.escapes,
            durationMinutes: 22,
          },
        ],
      },
    ],
  },
  {
    slug: "arabic-programming-basics",
    title: "أساسيات البرمجة للمبتدئين",
    shortDescription: "ابدأ رحلتك في البرمجة باللغة العربية: المفاهيم الأولى والمشروع التطبيقي.",
    description:
      "مسار عملي باللغة العربية لمن يبدأ البرمجة من الصفر: كيف يفكر الحاسوب، أساسيات لغة برمجة، ثم مشروع صغير تطبق فيه كل ما تعلمته.",
    categorySlug: "programming",
    instructorName: "هالة يوسف",
    instructorBio: "مهندسة برمجيات ومدرّبة تقنيّة.",
    level: "BEGINNER",
    language: "ar",
    objectives: [
      "فهم طريقة تفكير الحاسوب وتنفيذ الأوامر",
      "كتابة أول البرامج بلغة برمجة حقيقية",
      "فهم المتغيرات والشروط والحلقات",
      "بناء مشروع صغير تطبّق فيه كل ما تعلمته",
    ],
    prerequisites: ["لا تحتاج أي خبرة برمجية مسبقة — فقط حاسوب واتصال بالإنترنت"],
    pricingModel: "FREE",
    status: "PUBLISHED",
    sections: [
      {
        order: 1,
        title: "مقدمة إلى البرمجة",
        lessons: [
          {
            order: 1,
            title: "مرحبًا بك",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.blazes,
            durationMinutes: 6,
            isPreview: true,
          },
          {
            order: 2,
            title: "كيف يفكر الحاسوب",
            type: "TEXT",
            content:
              "البرمجة هي كتابة تعليمات دقيقة ينفذها الحاسوب بالترتيب. في هذا الدرس نفكك مشكلة يومية إلى خطوات صغيرة واضحة، وهي المهارة التي تبني عليها كل لغة برمجة لاحقًا.",
            durationMinutes: 10,
          },
          {
            order: 3,
            title: "أدوات المبتدئ",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.fun,
            durationMinutes: 9,
          },
        ],
      },
      {
        order: 2,
        title: "مشروعك الأول",
        lessons: [
          {
            order: 1,
            title: "اختيار المشروع",
            type: "TEXT",
            content:
              "أفضل مشروع أول هو صغير ومُحفّز. نقترح ثلاثة أفكار (آلة حاسبة، قائمة مهام، لعبة تخمين) ونختار معًا ما يناسبك لتطبق عليه المتتالي والشروط.",
            durationMinutes: 11,
          },
          {
            order: 2,
            title: "تنفيذ المشروع",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.escapes,
            durationMinutes: 16,
          },
          {
            order: 3,
            title: "موارد إضافية",
            type: "RESOURCE",
            content: "روابط وموارد لمواصلة التعلّم بعد المشروع الأول.",
            durationMinutes: 5,
            resources: [
              {
                title: "دليل HTML للمبتدئين",
                url: "https://developer.mozilla.org/ar/docs/Learn/HTML/Introduction_to_HTML",
                kind: "LINK",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    slug: "business-fundamentals",
    title: "Business Fundamentals: Finance and Strategy",
    shortDescription:
      "Read financial statements, evaluate business models, and run a strategy toolkit you can reuse.",
    description:
      "The business literacy every professional needs: how money flows through a company, how to read the three statements, and how strategy frameworks help you decide where to play and how to win.",
    categorySlug: "business",
    instructorName: "David Miller",
    instructorBio: "Strategy consultant turned educator.",
    level: "ADVANCED",
    language: "en",
    objectives: [
      "Read the three financial statements and connect them",
      "Evaluate a business model and its unit economics",
      "Apply strategy frameworks to real decisions",
      "Build a one-page strategy you can defend",
    ],
    prerequisites: ["Comfortable with basic arithmetic and business vocabulary"],
    pricingModel: "PREMIUM",
    price: 39,
    currency: "USD",
    status: "PUBLISHED",
    sections: [
      {
        order: 1,
        title: "Finance Essentials",
        lessons: [
          {
            order: 1,
            title: "The Three Statements",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.joyrides,
            durationMinutes: 19,
            isPreview: true,
          },
          {
            order: 2,
            title: "Reading an Income Statement",
            type: "TEXT",
            content:
              "Revenue is not profit. We walk one real-style income statement line by line, from revenue down to net income, and learn the ratios that reveal the story between the lines.",
            durationMinutes: 16,
          },
        ],
      },
      {
        order: 2,
        title: "Strategy Toolkit",
        lessons: [
          {
            order: 1,
            title: "Where to Play, How to Win",
            type: "VIDEO",
            videoUrl: SAMPLE_VIDEOS.meltdowns,
            durationMinutes: 17,
          },
          {
            order: 2,
            title: "Business Model Canvas",
            type: "TEXT",
            content:
              "The canvas compresses a business into nine blocks. We fill one for a coffee shop and one for a SaaS product, then compare where each makes money and where each can break.",
            durationMinutes: 14,
          },
          {
            order: 3,
            title: "Case Exercise",
            type: "RESOURCE",
            content: "Case worksheet and grading rubric for the strategy exercise.",
            durationMinutes: 12,
            resources: [
              {
                title: "Case worksheet (sample file)",
                url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4",
                kind: "DOWNLOAD",
              },
            ],
          },
        ],
      },
    ],
  },
];

/** Deterministic database id for a demo course. */
export function demoCourseId(slug: string): string {
  return `${DEMO_ID_PREFIX}course-${slug}`;
}

/** Deterministic database id for a demo section (1-based order). */
export function demoSectionId(slug: string, sectionOrder: number): string {
  return `${DEMO_ID_PREFIX}${slug}-s${sectionOrder}`;
}

/** Deterministic database id for a demo lesson (1-based orders). */
export function demoLessonId(slug: string, sectionOrder: number, lessonOrder: number): string {
  return `${DEMO_ID_PREFIX}${slug}-s${sectionOrder}-l${lessonOrder}`;
}

/** Deterministic database id for a demo lesson resource. */
export function demoResourceId(
  slug: string,
  sectionOrder: number,
  lessonOrder: number,
  resourceIndex: number,
): string {
  return `${DEMO_ID_PREFIX}${slug}-s${sectionOrder}-l${lessonOrder}-r${resourceIndex}`;
}

/** Total minutes of a demo course, computed from its lesson durations. */
export function demoCourseEstimatedMinutes(course: DemoCourse): number {
  return course.sections.reduce(
    (total, section) =>
      total + section.lessons.reduce((sum, lesson) => sum + lesson.durationMinutes, 0),
    0,
  );
}
