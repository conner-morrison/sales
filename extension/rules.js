/**
 * The persona: every term list the qualification reads.
 *
 * Two stages read it:
 *
 *   CARD   the search result's title, and only that. A title naming a software role
 *          goes on to the lead page; a title naming something else is rejected; no
 *          title at all goes on too, since the lead page may have one.
 *
 *   LEAD   the full profile, against the filters chosen in the popup (filters.js):
 *          years of experience, tech-stack packs, and the "favourite" checks -- plus
 *          the fixed exclusion of cybersecurity backgrounds.
 *
 * Every term is matched as a whole word, case-insensitively; a space matches any run
 * of whitespace. Widening a list here widens the search -- nothing else does.
 */

export const DEFAULT_RULES = {
  /**
   * The title check. A title passes when it names a role below, unless it also names a
   * field that is not software ("Civil Engineer", "Interior Architect").
   *
   * `role_terms` stand on their own. `role_terms_need_software` are too broad on their
   * own -- most consultants and project managers are not in software. On the search
   * card they pass regardless, since a title is too short to tell; on the lead page
   * they need software beside them: a `software_context` word in the title, or a
   * `software_profile_terms` (or tech-stack) term anywhere in the profile.
   */
  role_terms: [
    "engineer", "engineering", "developer", "programmer", "architect",
    "software", "sre", "site reliability", "devops", "cto", "chief technology officer",
    "tech lead", "technical lead", "data scientist", "machine learning",
    // So "Quantum Researcher" and "Quantum Scientist" reach the lead page, where the
    // Quantum stack decides. It lets "Quantum Physicist" through too, on every run.
    "quantum",
  ],
  role_terms_need_software: [
    "project manager", "technical project manager", "program manager", "consultant",
  ],
  software_context: [
    "software", "it", "technical", "tech", "technology", "digital", "data", "cloud",
    "web", "app", "application", "applications", "systems", "solutions", "platform",
    "saas", "sap", "salesforce", "erp", "crm", "oracle", "ai", "ml", "devops",
    "agile", "scrum", "blockchain", "iot", "infrastructure", "integration", "dynamics",
  ],
  /**
   * Software, as the rest of a profile says it. Longer and stricter than
   * `software_context`, which is read in a title only: words like "it" and "app" mean
   * nothing in a paragraph of prose.
   */
  software_profile_terms: [
    "software", "software development", "software engineering", "saas", "cloud",
    "devops", "programming", "coding", "api", "apis", "microservices", "kubernetes",
    "docker", "aws", "azure", "gcp", "google cloud", "python", "java", "c#", "golang",
    "javascript", "typescript", "sql", "erp", "sap", "salesforce", "crm",
    "information technology", "it services", "it consulting", "digital transformation",
    "agile", "scrum", "sdlc", "web development", "mobile development", "ci/cd",
  ],
  non_software_fields: [
    "civil", "mechanical", "electrical", "chemical", "structural", "construction",
    "landscape", "interior", "building", "hvac", "petroleum", "mining", "biomedical",
    "manufacturing", "process", "sales", "field service", "marine", "aerospace",
    "automotive", "environmental", "geotechnical", "mep", "plumbing", "piping",
  ],

  /**
   * Excluded wherever it appears in the profile -- titles, headline, About, history,
   * skills -- whatever the popup says.
   */
  exclude_anywhere: ["cybersecurity", "cyber security", "cyber-security"],

  /**
   * Tech stacks: every profile is scored for all four, and the highest score is the
   * person's stack. No single word decides it.
   *
   * Each stack's words come in three tiers:
   *   title  found in the current job title or one held in the last `old_years` years.
   *          Worth `title` points, once per stack however many title words match.
   *   core   anywhere in the profile, `core` points each.
   *   weak   anywhere in the profile, `weak` points each. Words two stacks share are weak
   *          in both, so they never decide between them.
   * A word met only in a job that ended more than `old_years` years ago counts
   * `old_factor` of its worth. An entry that is an array is one word spelled several
   * ways: "ML" and "machine learning" count once.
   *
   * Full-stack is backend AND frontend: it scores only when its own words show both
   * ("full stack", MERN), or when the frontend and the backend words each reach
   * `side_min` points.
   */
  stack_scoring: {
    title: 3, core: 1, weak: 0.5, old_years: 5, old_factor: 0.5, min_points: 2,
    side_min: 1,
  },

  stack_tiers: {
    // No "transformers", "rag", "gpt" or "embeddings": each is as often something else
    // -- power transformers, RAG status reports, partition tables, word embeddings in a
    // linguistics thesis. Mentions of AI itself are weak: anyone can write "AI" in an
    // About; the tools and methods are what show the work.
    ai: {
      title: [
        "ml engineer", "machine learning engineer", "ai engineer", "deep learning engineer",
        "nlp engineer", "computer vision engineer", "mlops engineer", "llm engineer",
        "applied scientist", "ai researcher", "ml researcher", "machine learning researcher",
        "ai scientist", "machine learning scientist",
      ],
      core: [
        "pytorch", "tensorflow", "keras", "jax", "deep learning",
        ["neural network", "neural networks"], "computer vision",
        ["nlp", "natural language processing"],
        ["llm", "llms", "large language model", "large language models"],
        ["fine-tuning", "fine tuning", "finetuning"],
        ["retrieval augmented generation", "retrieval-augmented generation"],
        "langchain", "llamaindex", ["hugging face", "huggingface"], "mlops", "mlflow",
        "kubeflow", "sagemaker", "vertex ai", "reinforcement learning", "model training",
        ["vector database", "vector databases"], "xgboost", "stable diffusion",
      ],
      weak: [
        ["artificial intelligence", "ai"], ["machine learning", "ml"],
        ["generative ai", "genai", "gen ai"], "chatgpt", "openai", "prompt engineering",
        "agentic", ["ai agents", "ai agent"], ["scikit-learn", "sklearn"],
        "pandas", "numpy", "statistics",
      ],
    },
    // Engineering and science, not reporting: SQL and the BI tools alone are an
    // analyst's, and are weak. No bare "analytics": marketing, web and people analytics
    // are not data work.
    data: {
      title: [
        "data engineer", "analytics engineer", "etl developer", "etl engineer",
        "data architect", "data platform engineer", "data warehouse engineer",
        "data warehouse developer", "data scientist",
      ],
      core: [
        ["spark", "pyspark", "apache spark"], "airflow", "dbt", "snowflake", "databricks",
        "bigquery", "redshift", "hadoop", "hive", "flink", "kafka", "aws glue",
        ["azure synapse", "synapse analytics"], ["azure data factory", "data factory"],
        "delta lake", ["etl", "elt"], ["data pipeline", "data pipelines"],
        ["data warehouse", "data warehousing"], ["data lake", "data lakes"], "lakehouse",
        ["data modeling", "data modelling"], "data engineering", "data science",
        "big data", "data platform",
      ],
      weak: [
        "sql", "tableau", "power bi", "looker", "excel", "pandas", "numpy", "statistics",
        "business intelligence", ["data analyst", "data analytics", "data analysis"],
      ],
    },
    // Quantum software: the SDKs and the quantum-hardware employers are what show the
    // work. A bare "quantum" is weak -- it is also an employer name (Quantum Health,
    // Quantum Corp), a slogan ("quantum leap") and half of "post-quantum cryptography".
    // The physics words are weak too: a physicist needs software evidence beside them.
    quantum: {
      title: [
        "quantum software engineer", "quantum engineer", "quantum developer",
        "quantum computing engineer", "quantum algorithm engineer",
        "quantum algorithms engineer", "quantum research scientist", "quantum scientist",
        "quantum researcher", "quantum applications engineer", "quantum software developer",
      ],
      core: [
        "qiskit", "cirq", "q#", "pennylane", "pyquil", ["amazon braket", "braket"],
        "azure quantum",
        ["openqasm", "qasm"], ["cuda quantum", "cuda-q"], "ocean sdk",
        ["qubit", "qubits"], ["quantum computing", "quantum computer", "quantum computers"],
        ["quantum algorithm", "quantum algorithms"], ["quantum circuit", "quantum circuits"],
        "quantum error correction", "quantum software", "quantum information",
        "variational quantum", ["vqe", "variational quantum eigensolver"], "qaoa",
        "quantum annealing", "quantum simulation",
        "ionq", "rigetti", "quantinuum", "psiquantum", ["d-wave", "dwave"],
      ],
      weak: [
        "quantum", "quantum mechanics", "quantum physics", "quantum chemistry",
        "quantum optics", "linear algebra", "physics",
      ],
    },
    // Its own words say both sides at once; `front` and `back` say one side each.
    // No bare "react": in a profile it is as often the verb -- "react to incidents" --
    // as the library, which is named here by its other spellings. No bare "go" either.
    fullstack: {
      // Never Full-stack while the current title names one of these, whatever else the
      // profile shows: a DevOps engineer names the tools of the apps they deploy.
      exclude_titles: ["devops", "dev ops", "dev-ops"],
      title: ["full stack", "full-stack", "fullstack"],
      core: [["full stack", "full-stack", "fullstack"], "mern", "mean stack"],
      weak: [],
      front: {
        title: [
          "frontend", "front end", "front-end", "ui engineer", "ui developer",
          "react developer", "angular developer", "javascript developer",
        ],
        core: [
          ["react.js", "reactjs"], ["next.js", "nextjs"], ["angular", "angularjs"],
          ["vue", "vue.js", "vuejs"], "nuxt", "svelte", "typescript", "redux", "tailwind",
          ["front end", "front-end", "frontend"],
        ],
        weak: [
          "javascript", "html", "css",
          ["web developer", "web development", "web applications"],
        ],
      },
      back: {
        title: [
          "backend", "back end", "back-end", "java developer", ".net developer",
          "php developer", "node.js developer", "python developer",
        ],
        core: [
          ["node.js", "nodejs"], ["express.js", "expressjs"], "nestjs", "django", "flask",
          "fastapi", "ruby on rails", "laravel", "spring boot", ["asp.net", ".net"],
          "graphql", ["rest api", "rest apis", "restful"], "microservices", "php",
          ["back end", "back-end", "backend"],
        ],
        weak: [
          "java", "c#", "golang", "sql", "postgresql", "mysql", "mongodb", "redis",
          "kafka", "docker",
        ],
      },
    },
  },

  /** "Speaking": people whose work involves talking to an audience. */
  speaking: [
    "speaker", "public speaker", "public speaking", "keynote", "keynote speaker",
    "conference speaker", "speaking", "tutor", "tutoring", "teaching", "teacher",
    "teaching assistant", "professor", "assistant professor", "associate professor",
    "adjunct", "lecturer", "instructor", "trainer", "corporate trainer", "educator",
    "consultant", "consulting", "mentor", "mentoring", "coach", "coaching",
    "evangelist", "developer advocate", "devrel", "presenter", "podcast", "podcaster",
    "workshop", "workshops", "webinar", "webinars", "bootcamp", "course creator",
    "youtuber", "content creator", "moderator", "panelist",
  ],

  /**
   * "Big company": famous employers, tech or not. Matched against the companies in the
   * experience history only, so "used Google Cloud" in a description does not count.
   */
  big_companies: [
    "google", "alphabet", "microsoft", "ibm", "amazon", "aws", "amazon web services",
    "apple", "meta", "facebook", "instagram", "whatsapp", "netflix", "oracle", "intel",
    "cisco", "sap", "salesforce", "adobe", "nvidia", "amd", "qualcomm", "tesla",
    "spacex", "uber", "airbnb", "linkedin", "twitter", "x corp", "samsung", "sony",
    "siemens", "philips", "bosch", "general electric", "ge", "hp", "hewlett packard",
    "hewlett packard enterprise", "dell", "vmware", "red hat", "openai", "anthropic",
    "deepmind", "stripe", "paypal", "visa", "mastercard", "american express",
    "spotify", "shopify", "atlassian", "ebay", "booking.com", "expedia", "alibaba",
    "tencent", "baidu", "bytedance", "tiktok", "huawei", "lenovo", "infosys", "tcs",
    "tata consultancy services", "wipro", "accenture", "deloitte", "pwc",
    "pricewaterhousecoopers", "ey", "ernst & young", "kpmg", "mckinsey", "boston consulting group",
    "bcg", "bain", "capgemini", "goldman sachs", "jpmorgan", "jp morgan",
    "jpmorgan chase", "morgan stanley", "citi", "citigroup", "citibank",
    "bank of america", "wells fargo", "barclays", "hsbc", "ubs", "deutsche bank",
    "blackrock", "walmart", "target", "costco", "coca-cola", "pepsico",
    "procter & gamble", "p&g", "unilever", "nestle", "nestlé", "johnson & johnson",
    "pfizer", "novartis", "roche", "boeing", "airbus", "lockheed martin", "ford",
    "general motors", "toyota", "honda", "bmw", "mercedes-benz", "volkswagen",
    "shell", "exxonmobil", "chevron", "bp", "disney", "nike", "mcdonald's",
    "starbucks", "verizon", "at&t", "t-mobile", "comcast", "nokia", "ericsson",
  ],

  /** "Big university": famous universities, matched against education entries only. */
  big_universities: [
    "stanford", "mit", "massachusetts institute of technology", "harvard", "berkeley",
    "uc berkeley", "caltech", "california institute of technology", "princeton", "yale",
    "columbia university", "cornell", "university of pennsylvania", "upenn", "wharton",
    "carnegie mellon", "cmu", "university of chicago", "johns hopkins", "duke",
    "northwestern university", "brown university", "dartmouth", "ucla", "nyu",
    "new york university", "georgia tech", "georgia institute of technology",
    "university of michigan", "uiuc", "university of illinois", "university of washington",
    "university of texas at austin", "ut austin", "university of southern california",
    "usc", "oxford", "university of oxford", "cambridge", "university of cambridge",
    "imperial college", "ucl", "university college london", "london school of economics",
    "lse", "eth zurich", "epfl", "technical university of munich", "tum",
    "university of toronto", "university of waterloo", "mcgill", "university of british columbia",
    "ubc", "national university of singapore", "nus", "nanyang technological university",
    "ntu", "tsinghua", "peking university", "university of tokyo", "kyoto university",
    "seoul national university", "kaist", "iit", "indian institute of technology",
    "iisc", "indian institute of science", "technion", "weizmann", "university of melbourne",
    "university of sydney", "insead", "hec paris", "sorbonne", "karolinska",
  ],

  /**
   * "Degrees": what each selectable degree looks like in an education entry. A master's
   * that is an MBA counts as MBA, not as MS.
   */
  degrees: {
    bs: ["bachelor", "bachelors", "bachelor's", "bs", "b.s", "b.s.", "bsc", "b.sc",
         "b.sc.", "ba", "b.a", "b.a.", "b.e", "b.e.", "beng", "b.eng", "btech", "b.tech",
         "b.tech.", "undergraduate degree"],
    ms: ["master", "masters", "master's", "ms", "m.s", "m.s.", "msc", "m.sc", "m.sc.",
         "meng", "m.eng", "mtech", "m.tech", "m.tech.", "ma", "m.a", "m.a.", "mca"],
    phd: ["phd", "ph.d", "ph.d.", "doctorate", "doctor of philosophy", "dphil", "d.phil"],
    mba: ["mba", "m.b.a", "m.b.a.", "master of business administration", "executive mba",
          "emba"],
  },

  /**
   * The popup's CEO and HR tabs. Everything above is the Dev tab's, except the lists
   * every tab shares: exclude_anywhere, speaking, big_companies, big_universities and
   * degrees.
   *
   * A CEO or HR run judges the TITLE, not a tech stack:
   *
   *   CARD   the search card's title must name one of the roles -- the ticked ones, or
   *          any when none is ticked -- and none of `exclude_title`. No title goes on.
   *   LEAD   a CURRENT job (the title, or a role dated "Present") must name a ticked
   *          role, again with none of `exclude_title`. A past job never counts, so a
   *          "former CEO" is not a CEO.
   *
   * Company size is not judged here: no page this extension reads gives a headcount.
   * Set it in the Sales Navigator search itself (Company headcount), which costs no
   * page loads. The Company checks below are a backstop read from the profile's words.
   */
  personas: {
    ceo: {
      roles: {
        founder: ["founder", "co-founder", "cofounder", "co founder", "owner"],
        ceo: ["ceo", "chief executive officer", "chief executive", "president",
              "managing director"],
        cto: ["cto", "chief technology officer", "chief technical officer",
              ["vp engineering", "vp of engineering", "vice president of engineering",
               "vice president engineering"],
              ["head of engineering", "head of technology"]],
        vp: ["vp", "svp", "evp", "vice president", "head of", "general manager",
             "coo", "chief operating officer", "chief product officer", "cpo",
             "cio", "chief information officer", "chief revenue officer", "cro",
             "chief digital officer", "chief data officer"],
      },
      // "assistant" also covers "Assistant Vice President", which in banking is a
      // mid-level title rather than a decision maker. "product owner" and "process
      // owner" are jobs, not ownership.
      exclude_title: [
        "product owner", "process owner", "assistant", "executive assistant", "chief of staff", "intern", "internship",
        "student", "self-employed", "self employed", "freelance", "freelancer", "former",
        "retired", "aspiring", "seeking", "looking for",
      ],
      // Startup: a Founder title, or one of these in the current jobs, headline or About.
      startup_terms: [
        ["startup", "startups", "start-up", "start-ups", "start up"], "pre-seed", "seed",
        "seed stage", "series a", "series b", "series c", "venture-backed",
        "venture backed", "vc-backed", "vc backed", "y combinator", "yc", "techstars",
        "500 startups", "stealth", "stealth mode", "bootstrapped", "early-stage",
        "early stage",
      ],
    },
    hr: {
      roles: {
        recruiter: [
          "recruiter", "recruiting", "recruitment", "sourcer", "talent sourcer",
          "sourcing specialist", "sourcing partner", "headhunter",
        ],
        ta: ["talent acquisition", "talent partner", "talent lead", "head of talent",
             "talent acquisition partner", "talent acquisition manager"],
        hr: [
          ["hr manager", "human resources manager"], ["hr director", "director of hr",
          "director of human resources", "human resources director"],
          ["hr business partner", "hrbp"], ["head of hr", "head of human resources"],
          ["head of people", "vp people", "vp of people", "vp hr", "vp human resources",
           "vice president of people", "vice president, people",
           "vice president of human resources"],
          ["chief people officer", "chief human resources officer", "chro"],
          ["people operations", "people ops"], "people partner", "hr lead", "people lead",
          ["manager, hr", "manager, human resources", "manager of human resources"],
        ],
      },
      exclude_title: [
        "intern", "internship", "student", "aspiring", "seeking", "looking for",
        "retired", "former", "coordinator", "assistant",
      ],
      // Tech hiring: one of these in the current jobs, headline or About.
      tech_terms: [
        ["technical recruiter", "technical recruiting", "technical recruitment"],
        ["tech recruiter", "tech recruiting", "tech recruitment"],
        ["it recruiter", "it recruiting", "it recruitment"],
        ["engineering recruiter", "engineering recruiting", "engineering hiring"],
        ["technology recruiter", "technology recruiting", "technology recruitment"],
        ["technical sourcing", "technical sourcer"], "tech talent", "engineering talent",
        ["software engineers", "software engineer", "software engineering"],
        ["developers", "developer"], ["engineers", "engineering"], "software", "saas",
        "tech", "technology", "startup", "startups",
      ],
      // In-house only: rejected when the current jobs, headline or About say agency...
      agency_terms: [
        ["staffing", "staffing agency", "staffing firm", "staffing services"],
        ["recruitment agency", "recruiting agency", "recruitment firm", "recruiting firm"],
        ["headhunter", "headhunting", "head hunter"], "executive search",
        ["rpo", "recruitment process outsourcing"], "agency recruiter",
        "contract recruiter", "talent solutions",
      ],
      // ...or the current employer is one of these.
      agencies: [
        "hays", "robert half", "randstad", "adecco", "manpowergroup", "manpower",
        "kforce", "teksystems", "michael page", "pagegroup", "insight global",
        "robert walters", "aerotek", "kelly services", "allegis", "harvey nash",
        "korn ferry", "spencer stuart", "heidrick & struggles", "russell reynolds",
        "cybercoders", "jobot", "motion recruitment", "experis", "modis", "akkodis",
        "hirequest", "lucas group", "beacon hill", "apex systems", "nigel frank",
        "frank recruitment group", "tenth revolution group",
      ],
    },
  },
};
