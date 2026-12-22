'use strict';

/**
 * AfriTech Academy sample catalogue seed.
 *
 * Exports { seed(db) } where `db` is a node:sqlite DatabaseSync whose schema
 * has already been created by the backend (server/db/*). Seeding is
 * idempotent: if the courses table already contains any rows, nothing is
 * inserted.
 *
 * Honesty notes:
 *  - Every course is flagged sample=1. This is a starter catalogue that an
 *    admin/instructor is expected to review and replace with real, owned
 *    course material before charging real learners.
 *  - No instructors, reviews, ratings, enrolment counts or outcomes are
 *    invented: instructor_id is left NULL and no such fields are seeded.
 *  - Lessons have video_url = NULL. We do not hot-link or fabricate videos.
 *    Add only videos you own or are licensed to use.
 *
 * The insert layer introspects each table (PRAGMA table_info) and maps the
 * logical fields below onto whatever column names the backend schema uses,
 * so minor naming differences (price vs price_kes, objectives vs
 * learning_objectives, ...) do not break seeding.
 */

const P = 'Programming & Software Engineering';
const W = 'Web Development';
const M = 'Mobile Development';
const AI = 'Artificial Intelligence';
const SEC = 'Cybersecurity';
const ROB = 'Robotics & IoT';
const CLD = 'Cloud & DevOps';
const DS = 'Data Science';
const DB = 'Databases';
const UX = 'UI/UX Design';
const GAME = 'Game Development';
const BC = 'Blockchain';
const NET = 'Computer Networking';

/**
 * [title, category, level, "subtopic; subtopic; subtopic; subtopic"]
 * The four subtopics become the four modules of the course, and drive the
 * generated description, objectives, lessons, quiz and project, so each
 * course's material is specific to its own subject rather than identical
 * boilerplate with only the title swapped.
 */
const CATALOGUE = [
  // ---- Programming & Software Engineering (12) ----
  ['Python Programming Fundamentals', P, 'Beginner', 'variables, data types and operators; control flow with conditionals and loops; functions, modules and error handling; files, lists, dictionaries and small scripts'],
  ['Advanced Python for Professionals', P, 'Advanced', 'decorators, generators and context managers; classes, dataclasses and typing; concurrency with threads and asyncio; packaging, testing and performance profiling'],
  ['JavaScript Programming Essentials', P, 'Beginner', 'values, variables and operators; functions, scope and closures; arrays, objects and the DOM; events, fetch and asynchronous basics'],
  ['Modern JavaScript (ES6+) in Depth', P, 'Intermediate', 'arrow functions, destructuring and modules; promises and async/await; classes, prototypes and symbols; iterators, generators and functional patterns'],
  ['Java Programming Fundamentals', P, 'Beginner', 'the JVM, types and operators; classes, objects and methods; inheritance, interfaces and exceptions; collections, generics and file I/O'],
  ['Advanced Java and the JVM', P, 'Advanced', 'streams, lambdas and the collections framework; concurrency and the java.util.concurrent toolkit; JVM memory, garbage collection and tuning; building services with modern Java'],
  ['C Programming from Scratch', P, 'Beginner', 'compiling, types and operators in C; pointers and memory addresses; arrays, strings and structures; dynamic memory and file handling'],
  ['C++ Programming and the STL', P, 'Intermediate', 'classes, constructors and RAII; templates and the standard library containers; smart pointers and move semantics; algorithms, iterators and modern C++ idioms'],
  ['Data Structures and Algorithms', P, 'Intermediate', 'arrays, linked lists, stacks and queues; trees, heaps and hash tables; sorting and searching algorithms; graphs, recursion and complexity analysis'],
  ['Advanced Algorithms and Problem Solving', P, 'Expert', 'divide and conquer and greedy strategies; dynamic programming patterns; graph algorithms and shortest paths; string algorithms and interview-style problem solving'],
  ['Object-Oriented Programming Principles', P, 'Intermediate', 'encapsulation, abstraction and modelling classes; inheritance and polymorphism in practice; interfaces, composition and dependency inversion; SOLID principles and common design patterns'],
  ['Software Engineering and Clean Code', P, 'Intermediate', 'requirements, estimation and version control with Git; readable code, refactoring and code review; unit testing and test-driven development; documentation, releases and maintaining legacy code'],

  // ---- Web Development (13) ----
  ['HTML and CSS Foundations', W, 'Beginner', 'semantic HTML and accessible page structure; CSS selectors, the box model and typography; Flexbox and Grid layouts; forms, images and publishing a first website'],
  ['Responsive Web Design', W, 'Intermediate', 'mobile-first design and media queries; fluid layouts with Flexbox and Grid; responsive images and performance budgets; testing across devices and browsers'],
  ['Frontend Development with React', W, 'Intermediate', 'components, props and JSX; state, effects and forms in React; routing and data fetching; building and deploying a React application'],
  ['Advanced React Patterns', W, 'Advanced', 'custom hooks and composition patterns; state management at scale; performance profiling and memoisation; testing, accessibility and design systems in React'],
  ['Next.js Full-Stack Development', W, 'Intermediate', 'the App Router, layouts and server components; data fetching, caching and server actions; authentication and protected routes; deploying and optimising a Next.js app'],
  ['Node.js and Express APIs', W, 'Intermediate', 'Node.js runtime, modules and npm; Express routing and middleware; building REST endpoints with validation; authentication, error handling and deployment'],
  ['PHP Programming Fundamentals', W, 'Beginner', 'PHP syntax, variables and control flow; forms, sessions and cookies; working with MySQL from PHP; structuring a small PHP web application'],
  ['Laravel Web Development', W, 'Intermediate', 'routing, controllers and Blade templates; Eloquent models and migrations; authentication, authorisation and validation; queues, mail and deploying Laravel'],
  ['Django Web Development', W, 'Intermediate', 'Django projects, apps and the ORM; views, templates and URL routing; forms, authentication and the admin site; REST APIs with Django and deployment'],
  ['Full-Stack Web Development Bootcamp', W, 'Intermediate', 'frontend foundations with HTML, CSS and JavaScript; backend APIs and databases; authentication, payments and file uploads; deploying, monitoring and maintaining a full-stack app'],
  ['REST API Design and Development', W, 'Intermediate', 'resources, verbs and status codes; request validation and error formats; authentication with tokens and API keys; versioning, documentation and API testing'],
  ['Web Security Essentials', W, 'Intermediate', 'the OWASP Top 10 in plain language; injection, XSS and CSRF defences; secure authentication and session management; HTTPS, headers and security testing basics'],
  ['Progressive Web Apps (PWA)', W, 'Advanced', 'the web app manifest and installability; service workers and offline caching strategies; background sync and push notifications; measuring and improving PWA performance'],

  // ---- Mobile Development (8) ----
  ['Android Development with Kotlin', M, 'Beginner', 'Kotlin essentials for Android; activities, layouts and Jetpack Compose basics; navigation, lists and local storage; building and testing a first Android app'],
  ['Advanced Android Architecture', M, 'Advanced', 'MVVM, repositories and dependency injection; coroutines, flows and offline-first data; WorkManager, notifications and background tasks; testing, profiling and Play Store release'],
  ['Flutter Cross-Platform Development', M, 'Intermediate', 'Dart essentials and the widget tree; layouts, navigation and state management; forms, APIs and local storage in Flutter; building and releasing for Android and iOS'],
  ['Dart Programming for Flutter', M, 'Beginner', 'Dart types, functions and control flow; classes, mixins and generics; futures, streams and async Dart; null safety and writing clean Dart code'],
  ['React Native Mobile Development', M, 'Intermediate', 'React Native components and styling; navigation and state management; device APIs, storage and networking; building, testing and publishing React Native apps'],
  ['iOS Development with Swift', M, 'Beginner', 'Swift syntax, optionals and collections; SwiftUI views, state and navigation; lists, forms and local data; building and testing a first iOS app'],
  ['Advanced iOS and SwiftUI', M, 'Advanced', 'Swift concurrency and Combine; Core Data and SwiftData persistence; networking, authentication and app architecture; testing, performance and App Store release'],
  ['Mobile UI/UX and App Publishing', M, 'Intermediate', 'mobile design patterns and thumb-friendly layouts; prototyping and testing app flows; app store listings, screenshots and ASO basics; releases, analytics and handling user feedback'],

  // ---- Artificial Intelligence (11) ----
  ['Artificial Intelligence Foundations', AI, 'Beginner', 'what AI is and where it is used; data, models and training in plain language; narrow AI, general AI and common misconceptions; responsible use and AI careers'],
  ['Machine Learning Fundamentals', AI, 'Intermediate', 'supervised learning: regression and classification; training, validation and test data; feature engineering and model evaluation; building a first ML pipeline in Python'],
  ['Advanced Machine Learning', AI, 'Advanced', 'ensembles, gradient boosting and hyperparameter tuning; unsupervised learning and dimensionality reduction; imbalanced data and advanced evaluation; interpretability and model monitoring'],
  ['Deep Learning with PyTorch', AI, 'Advanced', 'tensors, autograd and training loops; convolutional networks for images; sequence models and transformers; transfer learning and deploying PyTorch models'],
  ['Deep Learning with TensorFlow and Keras', AI, 'Advanced', 'Keras models and training workflows; CNNs and image augmentation; RNNs, LSTMs and embeddings; saving, serving and optimising TensorFlow models'],
  ['Generative AI Applications', AI, 'Intermediate', 'how large language models work; building chat and content features with LLM APIs; retrieval-augmented generation (RAG) basics; costs, safety, evaluation and guardrails'],
  ['Prompt Engineering Essentials', AI, 'Beginner', 'clear instructions, context and examples; structured prompts for writing and coding; checking, iterating and avoiding hallucinations; prompt patterns for work and study'],
  ['Natural Language Processing', AI, 'Intermediate', 'text cleaning, tokenisation and embeddings; classification and sentiment analysis; sequence models and transformer basics; building an NLP application end to end'],
  ['Computer Vision Fundamentals', AI, 'Intermediate', 'images as data and OpenCV basics; classification and object detection; segmentation and tracking; deploying a vision model to an app'],
  ['AI Chatbots and LLM Integration', AI, 'Advanced', 'designing conversation flows and intents; connecting LLMs to your own data and tools; function calling and agent patterns; testing, logging and improving a chatbot'],
  ['MLOps and Model Deployment', AI, 'Expert', 'packaging models and reproducible training; serving models behind APIs; monitoring drift, latency and cost; CI/CD for machine learning systems'],

  // ---- Cybersecurity (8) ----
  ['Cybersecurity Foundations', SEC, 'Beginner', 'threats, attackers and the CIA triad; passwords, MFA and account security; malware, phishing and social engineering; security careers and lab safety'],
  ['Ethical Hacking Essentials', SEC, 'Intermediate', 'reconnaissance and footprinting in a lab; scanning and enumeration techniques; vulnerability assessment and reporting; legal, ethical and scope boundaries'],
  ['Penetration Testing in Practice', SEC, 'Expert', 'planning a scoped penetration test; exploitation in an isolated lab environment; privilege escalation and lateral movement concepts; writing a professional findings report'],
  ['Web Application Security Testing', SEC, 'Advanced', 'mapping an application and its attack surface; testing authentication and session handling; injection and access-control testing; reporting and retesting web vulnerabilities'],
  ['Digital Forensics Fundamentals', SEC, 'Intermediate', 'evidence handling and chain of custody; disk and file system forensics basics; memory and log analysis; writing a forensics report'],
  ['Network Security and Firewalls', SEC, 'Intermediate', 'network threats and segmentation; firewalls, VPNs and secure remote access; intrusion detection and monitoring; hardening routers, switches and Wi-Fi'],
  ['Security Operations and Incident Response', SEC, 'Advanced', 'SIEM, alerting and triage workflows; incident response phases and playbooks; threat hunting fundamentals; post-incident review and improvement'],
  ['Cryptography Essentials', SEC, 'Intermediate', 'symmetric and asymmetric encryption; hashing, salting and password storage; TLS certificates and key management; common cryptographic mistakes to avoid'],

  // ---- Robotics & IoT (7) ----
  ['Robotics Foundations', ROB, 'Beginner', 'what robots are made of: sensors, actuators and controllers; motors, servos and movement basics; feedback loops and simple autonomy; planning and building a first robot'],
  ['Arduino Programming and Electronics', ROB, 'Beginner', 'circuits, voltage, current and safety; digital and analogue pins with Arduino; sensors, LEDs, buzzers and displays; building and debugging Arduino projects'],
  ['Advanced Arduino Projects', ROB, 'Intermediate', 'interrupts, timers and PWM in depth; I2C, SPI and serial communication; data logging and wireless modules; power management and project enclosures'],
  ['Raspberry Pi Projects', ROB, 'Beginner', 'setting up Raspberry Pi OS and Linux basics; GPIO, sensors and camera modules; Python on the Pi and automation scripts; turning a Pi into a small server or kiosk'],
  ['Embedded Systems Programming', ROB, 'Intermediate', 'microcontrollers, registers and datasheets; C for embedded targets and toolchains; interrupts, timers and peripheral drivers; debugging with serial, logic analysers and scopes'],
  ['Internet of Things (IoT) Fundamentals', ROB, 'Intermediate', 'IoT architecture: devices, gateways and cloud; sensors, connectivity and power budgets; MQTT and device messaging; security and privacy for connected devices'],
  ['IoT with ESP32 and Sensors', ROB, 'Advanced', 'ESP32 programming with Arduino and ESP-IDF; Wi-Fi, BLE and sensor integration; sending data to dashboards and APIs; OTA updates and field deployment'],

  // ---- Cloud & DevOps (8) ----
  ['Cloud Computing Foundations', CLD, 'Beginner', 'IaaS, PaaS and SaaS explained; regions, availability and shared responsibility; compute, storage and networking basics; cloud costs and choosing a provider'],
  ['AWS Cloud Essentials', CLD, 'Beginner', 'IAM, EC2 and S3 fundamentals; VPC networking basics; databases and serverless on AWS; billing, budgets and the Well-Architected basics'],
  ['Microsoft Azure Fundamentals', CLD, 'Beginner', 'Azure subscriptions, resource groups and identity; virtual machines and App Service; Azure storage and databases; cost management and governance basics'],
  ['Google Cloud Platform Essentials', CLD, 'Intermediate', 'projects, IAM and Compute Engine; Cloud Storage and Cloud SQL; Cloud Run and serverless options; logging, monitoring and cost controls'],
  ['DevOps Fundamentals', CLD, 'Intermediate', 'DevOps culture and the delivery pipeline; Git workflows and branching strategies; automation, configuration and environments; monitoring, incidents and blameless reviews'],
  ['Docker and Containers', CLD, 'Intermediate', 'images, containers and Dockerfiles; volumes, networks and Compose; multi-stage builds and image hygiene; registries and running containers in production'],
  ['Kubernetes in Practice', CLD, 'Expert', 'pods, deployments and services; config, secrets and persistent storage; ingress, scaling and rolling updates; observability and troubleshooting clusters'],
  ['CI/CD Pipelines and Automation', CLD, 'Advanced', 'designing a build-test-deploy pipeline; automated testing and quality gates; infrastructure as code basics; secrets, approvals and safe rollbacks'],

  // ---- Data Science (7) ----
  ['Data Science Foundations', DS, 'Beginner', 'the data science workflow end to end; spreadsheets to Python: tools of the trade; asking good questions of data; communicating findings clearly'],
  ['Data Analysis with Python and Pandas', DS, 'Intermediate', 'loading and cleaning data with Pandas; grouping, merging and reshaping data; exploratory analysis and visualisation; reproducible notebooks and reports'],
  ['Statistics for Data Science', DS, 'Intermediate', 'descriptive statistics and distributions; sampling, confidence intervals and hypothesis tests; correlation, regression and causation; A/B testing fundamentals'],
  ['Data Visualisation and Storytelling', DS, 'Intermediate', 'choosing the right chart for the message; colour, labels and honest scales; dashboards that people actually read; presenting data to non-technical audiences'],
  ['SQL for Data Analysis', DS, 'Beginner', 'selecting, filtering and sorting data; joins, grouping and aggregations; subqueries and common table expressions; window functions for analysis'],
  ['Big Data Fundamentals', DS, 'Advanced', 'when data outgrows one machine; distributed storage and processing concepts; batch versus streaming pipelines; data lakes, warehouses and governance'],
  ['Business Intelligence and Dashboards', DS, 'Intermediate', 'KPIs and metrics that matter; modelling data for reporting; building dashboards in BI tools; data quality and stakeholder reviews'],

  // ---- Databases (6) ----
  ['Database Design and SQL', DB, 'Beginner', 'tables, keys and relationships; normalisation without the jargon overload; writing SQL queries with confidence; designing a database for a real application'],
  ['MySQL in Practice', DB, 'Intermediate', 'MySQL setup, users and permissions; indexes and query performance basics; transactions, views and stored routines; backup, restore and replication concepts'],
  ['PostgreSQL for Developers and Admins', DB, 'Advanced', 'PostgreSQL data types, JSONB and extensions; indexing strategies and EXPLAIN plans; transactions, locking and concurrency; backup, replication and tuning'],
  ['MongoDB and NoSQL Databases', DB, 'Intermediate', 'documents, collections and schema design trade-offs; CRUD, aggregation pipelines and indexes; when NoSQL fits and when it does not; scaling and consistency basics'],
  ['Redis and Caching Strategies', DB, 'Advanced', 'Redis data structures and expiry; cache-aside, write-through and invalidation; sessions, queues and rate limiting with Redis; persistence, replication and failure modes'],
  ['Database Performance and Optimisation', DB, 'Expert', 'reading query plans and finding bottlenecks; index design for real workloads; connection pooling and workload isolation; capacity planning and safe schema changes'],

  // ---- UI/UX Design (6) ----
  ['UI/UX Design Foundations', UX, 'Beginner', 'user-centred design and the design process; layout, typography and colour basics; wireframes to high-fidelity mockups; presenting and critiquing design work'],
  ['Figma for UI Design', UX, 'Beginner', 'Figma frames, components and auto layout; styles, variables and design libraries; prototyping interactions and flows; handoff to developers'],
  ['User Research and Usability Testing', UX, 'Intermediate', 'planning interviews and surveys; personas, journey maps and problem framing; running usability tests on a budget; turning findings into design decisions'],
  ['Design Systems and Prototyping', UX, 'Advanced', 'tokens, components and documentation; consistency across web and mobile; advanced prototyping and micro-interactions; governing and evolving a design system'],
  ['Accessibility in Digital Design', UX, 'Intermediate', 'WCAG principles in plain language; colour contrast, focus and keyboard use; designing for screen readers and low bandwidth; testing accessibility with real tools'],
  ['Graphic Design for Developers', UX, 'Beginner', 'visual hierarchy and composition; colour theory and typography pairing; icons, images and brand basics; exporting assets for web and mobile'],

  // ---- Game Development (5) ----
  ['Game Development Foundations', GAME, 'Beginner', 'the game loop and core mechanics; sprites, animation and sound basics; levels, scoring and game feel; finishing and sharing a first game'],
  ['Unity Game Development with C#', GAME, 'Intermediate', 'Unity editor, scenes and prefabs; C# scripting for gameplay; physics, animation and UI in Unity; building and publishing a Unity game'],
  ['Unreal Engine Game Development', GAME, 'Advanced', 'Unreal editor, actors and Blueprints; materials, lighting and level design; gameplay systems and AI basics; packaging and optimising an Unreal project'],
  ['Godot Game Development', GAME, 'Beginner', 'Godot scenes, nodes and GDScript; 2D movement, collisions and animation; UI, menus and saving progress; exporting a Godot game'],
  ['2D Game Development with JavaScript', GAME, 'Intermediate', 'canvas rendering and the game loop; input, sprites and tile maps; collision, physics and enemy behaviour; sound, polish and publishing to the web'],

  // ---- Blockchain (5) ----
  ['Blockchain Fundamentals', BC, 'Beginner', 'blocks, chains and distributed ledgers; wallets, keys and transactions; consensus explained without hype; real use cases, limits and risks'],
  ['Smart Contracts with Solidity', BC, 'Intermediate', 'Solidity syntax and contract structure; deploying and testing contracts; tokens and common contract patterns; security pitfalls and auditing basics'],
  ['Web3 Application Development', BC, 'Intermediate', 'connecting a frontend to a wallet; reading and writing contract state; handling networks, gas and errors; testing a decentralised app end to end'],
  ['Cryptocurrency and Digital Assets Literacy', BC, 'Beginner', 'how cryptocurrencies work and why prices move; exchanges, wallets and custody safety; scams, volatility and consumer protection; regulation and tax awareness basics'],
  ['Blockchain for Business and Supply Chains', BC, 'Advanced', 'permissioned versus public chains; traceability and provenance design; identity, credentials and verification; pilots, governance and measuring value'],

  // ---- Computer Networking (6) ----
  ['Computer Networking Foundations', NET, 'Beginner', 'the OSI and TCP/IP models in practice; IP addressing and subnetting basics; switches, routers and home networks; DNS, DHCP and everyday troubleshooting'],
  ['TCP/IP and Network Protocols', NET, 'Intermediate', 'TCP, UDP and reliable delivery; HTTP, DNS, SMTP and other core protocols; packet capture with Wireshark; diagnosing latency and packet loss'],
  ['Network Administration Essentials', NET, 'Intermediate', 'configuring routers and switches; VLANs and network segmentation; user access, DHCP and DNS administration; monitoring, backups and documentation'],
  ['Linux Administration for Developers', NET, 'Intermediate', 'the Linux command line with confidence; users, permissions and processes; services, logs and scheduled tasks; securing and updating a Linux server'],
  ['Wireless Networking and Wi-Fi Design', NET, 'Intermediate', 'how Wi-Fi works: bands, channels and interference; planning coverage for homes and offices; securing wireless networks; troubleshooting slow or dropping Wi-Fi'],
  ['Advanced Networking and Troubleshooting', NET, 'Advanced', 'routing protocols and redundancy concepts; NAT, VPNs and remote access design; systematic fault isolation under pressure; designing networks that scale'],
];

// A few genuinely free starter courses; everything else is priced in KES.
const FREE_TITLES = new Set([
  'HTML and CSS Foundations',
  'Prompt Engineering Essentials',
  'Cloud Computing Foundations',
  'UI/UX Design Foundations',
]);

const TOOLS_BY_CATEGORY = {
  [P]: 'A computer, a code editor such as VS Code, Git, and the language runtime for this course',
  [W]: 'A computer, a modern browser with developer tools, VS Code, and Git',
  [M]: 'A computer, the platform SDK/emulator for this course, and a physical phone for final testing if available',
  [AI]: 'A computer with Python, Jupyter or VS Code, and a free-tier notebook environment if your machine is modest',
  [SEC]: 'A computer, a virtual machine for an isolated practice lab, and the tools introduced in the lessons (lab use only)',
  [ROB]: 'The board/kit named in the course (or a simulator), a computer, and basic hand tools where hardware is involved',
  [CLD]: 'A computer, a terminal, Git, and a free-tier or sandbox cloud account (set billing alerts before you start)',
  [DS]: 'A computer with Python and Jupyter/VS Code, or a spreadsheet application for the spreadsheet-based lessons',
  [DB]: 'A computer, the database engine for this course (local install or free tier), and a SQL client',
  [UX]: 'A computer with a browser; Figma (free tier is enough) where the course uses it, plus pen and paper for sketching',
  [GAME]: 'A computer and the game engine/runtime named in the course (free tiers are sufficient)',
  [BC]: 'A computer, a browser, a testnet wallet with test funds only, and a code editor',
  [NET]: 'A computer, a terminal, and packet-capture/simulation tools introduced in the lessons',
};

const PREREQUISITES_BY_LEVEL = {
  Beginner: 'Basic computer literacy: using a browser, files and folders, and typing. No prior experience in this subject is assumed.',
  Intermediate: 'Comfort with the fundamentals of this subject (or the matching Beginner course here), basic computer literacy, and willingness to practise between lessons.',
  Advanced: 'Solid working knowledge of this subject, experience completing small projects on your own, and comfort reading documentation.',
  Expert: 'Professional or equivalent experience in this subject, prior production/project work, and comfort with the underlying tools and theory.',
};

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function priceFor(level, index, title) {
  if (FREE_TITLES.has(title)) return 0;
  // Deterministic spread from the title so prices vary within each band.
  const spread = [...title].reduce((sum, ch) => sum + ch.charCodeAt(0), index);
  switch (level) {
    case 'Beginner': return 1500 + (spread % 5) * 500; // 1,500–3,500
    case 'Intermediate': return 3500 + (spread % 7) * 500; // 3,500–6,500
    case 'Advanced': return 6500 + (spread % 7) * 500; // 6,500–9,500
    case 'Expert': return 9000 + (spread % 7) * 500; // 9,000–12,000
    default: return 2500;
  }
}

function durationFor(level, index) {
  switch (level) {
    case 'Beginner': return 6 + (index % 7); // 6–12 hours
    case 'Intermediate': return 12 + (index % 13); // 12–24 hours
    case 'Advanced': return 20 + (index % 17); // 20–36 hours
    case 'Expert': return 30 + (index % 19); // 30–48 hours
    default: return 10;
  }
}

/** Expand one catalogue row into a full course object with nested content. */
function buildCourse(row, index) {
  const [title, category, level, topicText] = row;
  const topics = topicText.split(';').map((t) => t.trim()).filter(Boolean);
  while (topics.length < 4) topics.push(`applying ${title.toLowerCase()} in a project`);
  const four = topics.slice(0, 4);

  const description =
    `${title} is a ${level.toLowerCase()}-level ${category} course built around four modules: ` +
    `${four.join('; ')}. Each module mixes short written lessons with practice you can do on modest ` +
    `hardware and a low-bandwidth connection, and the course ends with a portfolio project and a ` +
    `five-question knowledge check. Work through the modules in order, try every exercise yourself ` +
    `before reading the explanation, and keep notes of what breaks — that is where most of the learning happens.`;

  const objectives = [
    ...four.map((t) => `Explain and apply ${t}`),
    `Complete a portfolio project that demonstrates ${title.toLowerCase()} skills end to end`,
    'Describe common mistakes in this subject and how to avoid or debug them',
  ].join('\n');

  const modules = four.map((topic, moduleIndex) => ({
    title: capitalise(topic),
    sort_order: moduleIndex + 1,
    lessons: [0, 1, 2].map((lessonIndex) => {
      const lessonTitles = [
        `Getting started: ${topic}`,
        `Working through ${topic}`,
        `Practice lab: ${topic}`,
      ];
      const openings = [
        `This lesson introduces ${topic}, the focus of module ${moduleIndex + 1} of ${title}. ` +
          `Start by connecting it to what you already know from earlier modules, then read the ` +
          `explanation slowly and note any term you cannot yet define in your own words. ` +
          `In ${category}, being able to explain an idea plainly is usually the first sign that you actually understand it.`,
        `Now we go deeper into ${topic}. Work through the examples step by step rather than ` +
          `skimming them: predict what each step will do before you check, and when your prediction ` +
          `is wrong, write down why. That habit — predict, check, explain the difference — is what ` +
          `turns reading about ${topic} into being able to use it under pressure.`,
        `This practice lab is where ${topic} becomes a skill instead of a topic you have read about. ` +
          `Set a timer, attempt the exercise without looking back at the previous lessons, and only ` +
          `consult them when you are genuinely stuck. Struggling productively for a few minutes ` +
          `before checking is not wasted time; it is how the material sticks.`,
      ];
      const middles = [
        `As you study ${topic}, pay attention to the trade-offs rather than only the mechanics. ` +
          `Every technique in ${category} exists because it solves a problem, and it usually creates ` +
          `a smaller problem of its own. Ask yourself what would break if you skipped this step, ` +
          `what it costs in time, money or complexity, and when a simpler approach would be the better choice.`,
        `A common trap with ${topic} is copying a working example without changing anything. ` +
          `Instead, change one thing at a time — an input, a setting, an assumption — and observe ` +
          `the result. Keep a short log of what you changed and what happened. That log becomes ` +
          `your personal reference, and it is far more useful than re-reading the lesson later.`,
        `When your attempt at ${topic} does not work, debug systematically: reproduce the problem, ` +
          `shrink it to the smallest failing case, and check your assumptions one by one instead of ` +
          `changing several things at once. Write down the actual error or unexpected result before ` +
          `searching for help; a precise description of the problem usually points straight at the cause.`,
      ];
      const closings = [
        `Before moving on, summarise ${topic} in three or four sentences in your own words and ` +
          `list one question you still have. If you cannot summarise it, re-read the lesson and ` +
          `try the smallest example again — that is normal, and it is exactly how ${level.toLowerCase()}-level ` +
          `material in ${title} is meant to be learned.`,
        `Finish by connecting ${topic} back to the course project: note where you will use it, ` +
          `what could go wrong there, and how you will test that part. Learners who plan that ` +
          `connection as they go finish ${title} with a project that genuinely demonstrates the skill, ` +
          `rather than a folder of disconnected exercises.`,
        `Mark this lesson complete only once you have attempted the exercise yourself. Then ` +
          `compare your approach with the explanation, note one thing you would do differently ` +
          `next time, and carry that note into the next module of ${title}.`,
      ];
      return {
        title: lessonTitles[lessonIndex],
        content: `${openings[lessonIndex]}\n\n${middles[lessonIndex]}\n\n${closings[lessonIndex]}`,
        video_url: null, // Honest placeholder: no fabricated or hot-linked videos.
        duration_min: 15 + ((index + moduleIndex * 3 + lessonIndex) % 7) * 5, // 15–45 min
        sort_order: lessonIndex + 1,
        // First module (3 of 12 lessons = 25%) is a free preview.
        is_free: moduleIndex === 0 ? 1 : 0,
      };
    }),
  }));

  const quizTemplates = [
    (topic) => ({
      question: `What is the best first step when you start learning ${topic}?`,
      correct: `Work through a small example of ${topic} and explain each step in your own words`,
      distractors: [
        'Memorise definitions without trying any examples',
        'Skip the basics and copy a large finished project',
        'Wait until you feel fully confident before practising',
      ],
    }),
    (topic) => ({
      question: `Your attempt at ${topic} is not working. What should you do first?`,
      correct: 'Reproduce the problem, shrink it to the smallest failing case, and check assumptions one by one',
      distractors: [
        'Change several things at once until it happens to work',
        'Delete everything and avoid this topic in future',
        'Assume the tools are broken and stop investigating',
      ],
    }),
    (topic) => ({
      question: `Which habit best checks whether you truly understand ${topic}?`,
      correct: `Change one thing at a time in an example of ${topic} and predict the result before checking`,
      distractors: [
        'Re-reading the same lesson several times without practising',
        'Copying a working example exactly and moving on',
        'Only studying the night before an assessment',
      ],
    }),
    (topic) => ({
      question: `How should ${topic} show up in your course project?`,
      correct: `Used deliberately, with a note on where it is applied and how that part was tested`,
      distractors: [
        'Hidden so nobody can tell whether it was used',
        'Added at the very end without testing it',
        'Replaced by a screenshot of someone else\u2019s work',
      ],
    }),
    () => ({
      question: `What is the strongest evidence that you have completed ${title} successfully?`,
      correct: 'A finished portfolio project you can explain, plus the ability to debug it yourself',
      distractors: [
        'Having opened every lesson page at least once',
        'A certificate with no project or practice behind it',
        'Memorised answers to this quiz',
      ],
    }),
  ];

  const questions = quizTemplates.map((make, qIndex) => {
    const topic = four[Math.min(qIndex, 3)];
    const { question, correct, distractors } = make(topic);
    const answerIndex = (index + qIndex) % 4; // vary the correct position
    const options = [...distractors];
    options.splice(answerIndex, 0, correct);
    return { question, options, answer_index: answerIndex, sort_order: qIndex + 1 };
  });

  return {
    slug: slugify(title),
    title,
    category,
    level,
    description,
    objectives,
    prerequisites: PREREQUISITES_BY_LEVEL[level] || PREREQUISITES_BY_LEVEL.Beginner,
    price_kes: priceFor(level, index, title),
    duration_hours: durationFor(level, index),
    thumbnail_hue: (index * 47) % 360,
    sample: 1,
    published: 1,
    instructor_id: null, // No invented instructors.
    modules,
    quiz: { title: `${title} — Knowledge Check`, questions },
    project: {
      title: `${title} Portfolio Project`,
      description:
        `Build a small, complete piece of work that demonstrates ${title.toLowerCase()} end to end, ` +
        `drawing on all four modules: ${four.join('; ')}. Keep the scope modest enough to finish, ` +
        `but make it real: something you could show an employer, a client or a fellow learner and explain with confidence.`,
      objectives: four.map((t) => `Apply ${t} in a finished piece of work`).join('\n'),
      tools: TOOLS_BY_CATEGORY[category] || 'A computer and the tools introduced in the lessons',
      instructions: [
        '1. Write a one-paragraph plan: what you will build, who it is for, and what "done" looks like.',
        `2. Build the core first, using ${four[0]} and ${four[1]}.`,
        `3. Extend it with ${four[2]}, testing as you go rather than at the end.`,
        `4. Finish with ${four[3]}, then test the whole project as a user would.`,
        '5. Write a short README: what it does, how to run it, what you learned, and what you would improve next.',
      ].join('\n'),
      expected_outcome:
        `A finished, demonstrable project plus a README that explains your choices. ` +
        `You should be able to walk someone through how each module of ${title} contributed to the result.`,
      criteria: [
        'The project works end to end without manual fixes behind the scenes',
        'All four module topics are visibly applied, not just mentioned',
        'Code/design is organised and readable, with sensible names and structure',
        'The README explains setup, decisions, testing and known limitations honestly',
      ].join('\n'),
      // The backend schema stores a project as title/description/requirements,
      // so requirements carries the full brief in labelled sections. (If a
      // schema has the separate columns above, both are populated.)
      requirements: [
        'Objectives:',
        ...four.map((t) => `- Apply ${t} in a finished piece of work`),
        '',
        'Tools:',
        TOOLS_BY_CATEGORY[category] || 'A computer and the tools introduced in the lessons',
        '',
        'Instructions:',
        '1. Write a one-paragraph plan: what you will build, who it is for, and what "done" looks like.',
        `2. Build the core first, using ${four[0]} and ${four[1]}.`,
        `3. Extend it with ${four[2]}, testing as you go rather than at the end.`,
        `4. Finish with ${four[3]}, then test the whole project as a user would.`,
        '5. Write a short README: what it does, how to run it, what you learned, and what you would improve next.',
        '',
        'Expected outcome:',
        `A finished, demonstrable project plus a README that explains your choices. You should be able to walk someone through how each module of ${title} contributed to the result.`,
        '',
        'Assessment criteria:',
        '- The project works end to end without manual fixes behind the scenes',
        '- All four module topics are visibly applied, not just mentioned',
        '- Code/design is organised and readable, with sensible names and structure',
        '- The README explains setup, decisions, testing and known limitations honestly',
      ].join('\n'),
    },
  };
}

const COURSES = CATALOGUE.map(buildCourse);

const ANNOUNCEMENTS = [
  {
    title: 'Welcome to AfriTech Academy',
    body: 'Karibu! Browse the catalogue, preview the free first module of any course, and enrol when you are ready. ' +
      'Courses are designed to work on modest phones and low-bandwidth connections.',
  },
  {
    title: 'Sample catalogue — help us shape it',
    body: 'The starter catalogue is sample content so the platform can be reviewed end to end. ' +
      'Instructors and admins: replace sample lessons with your own material before opening paid enrolment to the public.',
  },
  {
    title: 'Paying with M-PESA',
    body: 'Checkout is being connected to Pesapal so you can pay with M-PESA and other local methods. ' +
      'Until live payments are switched on, checkout runs in sandbox/demo mode and no real money moves.',
  },
];

// ---------------------------------------------------------------------------
// Insert layer: map logical fields onto the backend's actual column names.
// ---------------------------------------------------------------------------

const COLUMN_ALIASES = {
  objectives: ['objectives', 'learning_objectives', 'outcomes'],
  prerequisites: ['prerequisites', 'requirements'],
  price_kes: ['price_kes', 'price', 'priceKes'],
  duration_hours: ['duration_hours', 'duration', 'durationHours'],
  thumbnail_hue: ['thumbnail_hue', 'hue', 'thumbnailHue'],
  sample: ['sample', 'is_sample'],
  published: ['published', 'is_published'],
  instructor_id: ['instructor_id', 'instructorId'],
  sort_order: ['sort_order', 'position', 'order_index'],
  content: ['content', 'body'],
  video_url: ['video_url', 'videoUrl'],
  duration_min: ['duration_min', 'duration_minutes', 'duration'],
  is_free: ['is_free', 'free', 'is_preview'],
  options_json: ['options_json', 'options'],
  answer_index: ['answer_index', 'correct_index', 'correct_answer'],
  expected_outcome: ['expected_outcome', 'expectedOutcome'],
  body: ['body', 'content', 'message'],
  created_at: ['created_at', 'createdAt'],
};

function tableColumns(db, table) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all();
  return new Set(rows.map((r) => r.name));
}

/**
 * Build a prepared INSERT for `table` from a logical record, keeping only
 * columns that exist (resolving aliases). Returns run(record) -> rowid.
 */
function makeInserter(db, table, logicalKeys) {
  const columns = tableColumns(db, table);
  if (columns.size === 0) {
    throw new Error(`seed: table "${table}" does not exist — run the backend schema first`);
  }
  const mapping = []; // [logicalKey, actualColumn]
  for (const key of logicalKeys) {
    const candidates = COLUMN_ALIASES[key] || [key];
    const actual = candidates.find((c) => columns.has(c));
    if (actual) mapping.push([key, actual]);
  }
  const cols = mapping.map(([, c]) => `"${c}"`).join(', ');
  const placeholders = mapping.map(() => '?').join(', ');
  const stmt = db.prepare(`INSERT INTO "${table}" (${cols}) VALUES (${placeholders})`);
  return (record) => {
    const values = mapping.map(([key]) => {
      const v = record[key];
      return v === undefined ? null : v;
    });
    const info = stmt.run(...values);
    return Number(info.lastInsertRowid);
  };
}

function countRows(db, table) {
  const row = db.prepare(`SELECT COUNT(*) AS c FROM "${table}"`).get();
  return Number(row.c);
}

/**
 * Seed the sample catalogue. Idempotent: does nothing if courses exist.
 * @param {import('node:sqlite').DatabaseSync} db schema already created
 * @returns {{seeded: boolean, courses: number, modules: number, lessons: number,
 *            quizzes: number, questions: number, projects: number, announcements: number}}
 */
function seed(db) {
  if (!db || typeof db.prepare !== 'function') {
    throw new TypeError('seed(db): expected a node:sqlite DatabaseSync instance');
  }
  const existing = countRows(db, 'courses');
  if (existing > 0) {
    return { seeded: false, courses: existing, modules: 0, lessons: 0, quizzes: 0, questions: 0, projects: 0, announcements: 0 };
  }

  const insertCourse = makeInserter(db, 'courses', [
    'slug', 'title', 'category', 'level', 'description', 'objectives', 'prerequisites',
    'price_kes', 'duration_hours', 'thumbnail_hue', 'sample', 'published',
    'instructor_id', 'created_at',
  ]);
  const insertModule = makeInserter(db, 'modules', ['course_id', 'title', 'sort_order']);
  const insertLesson = makeInserter(db, 'lessons', [
    'module_id', 'title', 'content', 'video_url', 'duration_min', 'sort_order', 'is_free',
  ]);
  const insertQuiz = makeInserter(db, 'quizzes', ['course_id', 'title', 'description']);
  const insertQuestion = makeInserter(db, 'quiz_questions', [
    'quiz_id', 'question', 'options_json', 'answer_index', 'sort_order',
  ]);
  const insertProject = makeInserter(db, 'projects', [
    'course_id', 'title', 'description', 'objectives', 'tools', 'instructions',
    'expected_outcome', 'criteria', 'requirements',
  ]);
  const insertAnnouncement = makeInserter(db, 'announcements', ['title', 'body', 'created_at']);

  const counts = { seeded: true, courses: 0, modules: 0, lessons: 0, quizzes: 0, questions: 0, projects: 0, announcements: 0 };
  const now = Date.now();
  const ownTransaction = !db.isTransaction;

  if (ownTransaction) db.exec('BEGIN');
  try {
    COURSES.forEach((course, index) => {
      const createdAt = new Date(now - (COURSES.length - index) * 3600_000).toISOString();
      const courseId = insertCourse({ ...course, created_at: createdAt });
      counts.courses += 1;

      for (const mod of course.modules) {
        const moduleId = insertModule({ course_id: courseId, title: mod.title, sort_order: mod.sort_order });
        counts.modules += 1;
        for (const lesson of mod.lessons) {
          insertLesson({ module_id: moduleId, ...lesson });
          counts.lessons += 1;
        }
      }

      const quizId = insertQuiz({
        course_id: courseId,
        title: course.quiz.title,
        description: `Five questions covering the four modules of ${course.title}.`,
      });
      counts.quizzes += 1;
      for (const q of course.quiz.questions) {
        insertQuestion({
          quiz_id: quizId,
          question: q.question,
          options_json: JSON.stringify(q.options),
          answer_index: q.answer_index,
          sort_order: q.sort_order,
        });
        counts.questions += 1;
      }

      insertProject({ course_id: courseId, ...course.project });
      counts.projects += 1;
    });

    // Populate the categories table too, if the schema has one.
    if (tableColumns(db, 'categories').size > 0 && countRows(db, 'categories') === 0) {
      const insertCategory = makeInserter(db, 'categories', ['name', 'slug']);
      for (const name of [...new Set(COURSES.map((c) => c.category))]) {
        insertCategory({ name, slug: slugify(name) });
      }
    }

    if (countRows(db, 'announcements') === 0) {
      ANNOUNCEMENTS.forEach((a, i) => {
        insertAnnouncement({ ...a, created_at: new Date(now - (ANNOUNCEMENTS.length - i) * 86400_000).toISOString() });
        counts.announcements += 1;
      });
    }

    if (ownTransaction) db.exec('COMMIT');
  } catch (err) {
    if (ownTransaction) {
      try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
    }
    throw err;
  }
  return counts;
}

module.exports = { seed, COURSES, CATALOGUE, ANNOUNCEMENTS };
