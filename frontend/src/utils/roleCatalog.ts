export interface DynamicRoleOption {
  key: string;
  id: string;
  title: string;
}

const INDUSTRY_ROLE_CATALOG: Record<string, string[]> = {
  'information technology': [
    'Software Engineer',
    'Backend Engineer',
    'Frontend Developer',
    'Full Stack Engineer',
    'Associate AI Engineer',
    'AI / ML Engineer',
    'GenAI / LLM Engineer',
    'NLP / RAG Engineer',
    'Applied Scientist',
    'Data Scientist',
    'Data Engineer',
    'Analytics Engineer',
    'DevOps Engineer',
    'Site Reliability Engineer (SRE)',
    'Cloud Architect',
    'Platform Engineer',
    'Cybersecurity Engineer',
    'QA / SDET Engineer',
    'Mobile Developer (iOS / Android)',
    'Product Manager',
    'UI/UX Designer',
    'Solutions Architect',
    'Engineering Manager',
  ],
  'banking and finance': [
    'Financial Analyst',
    'Risk Analyst',
    'Investment Banking Associate',
    'Quantitative Developer',
    'Fintech Backend Engineer',
    'Compliance & AML Analyst',
    'Portfolio Analyst',
    'Corporate Finance Manager',
  ],
  'healthcare and medical': [
    'Clinical Research Coordinator',
    'Healthcare Operations Manager',
    'Health Informatics Specialist',
    'Biomedical Data Analyst',
    'Healthcare Product Manager',
    'Clinical Data Manager',
  ],
  'human resources': [
    'Technical Recruiter',
    'HR Business Partner',
    'Compensation & Benefits Analyst',
    'Talent Acquisition Lead',
    'People Analytics Specialist',
    'Organizational Development Manager',
  ],
  'marketing and sales': [
    'Product Marketing Manager',
    'Enterprise Account Executive',
    'Performance Marketing Specialist',
    'Growth Marketing Manager',
    'Sales Engineer',
    'Customer Success Manager',
    'Revenue Operations Analyst',
  ],
  consulting: [
    'Management Consultant',
    'Strategy Associate',
    'Technology Transformation Consultant',
    'Data & Analytics Consultant',
    'Business Analyst',
  ],
};

export function getIndustryRoleOptions(
  industryName?: string,
  dbRoles: Array<{ id: string; title: string }> = [],
): DynamicRoleOption[] {
  const seen = new Set<string>();
  const options: DynamicRoleOption[] = [];

  for (const r of dbRoles) {
    const norm = r.title.trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    options.push({ key: r.id, id: r.id, title: r.title });
  }

  const fallbackId = dbRoles[0]?.id || '';
  const indKey = (industryName || '').trim().toLowerCase();
  const catalog = INDUSTRY_ROLE_CATALOG[indKey] || [];
  for (const title of catalog) {
    const norm = title.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    options.push({
      key: fallbackId ? `${fallbackId}::${title}` : title,
      id: fallbackId,
      title,
    });
  }

  return options;
}

export function getDynamicSubjectSuggestions(
  industryName?: string,
  roleTitle?: string,
  categories: Array<{ name: string }> = [],
  profileSkills: string[] = [],
): string[] {
  const role = (roleTitle || '').toLowerCase();
  const ind = (industryName || '').toLowerCase();
  let roleSubjects: string[] = [];

  const isTechIndustry =
    !ind ||
    ind.includes('information technology') ||
    ind.includes('software') ||
    ind.includes('tech') ||
    ind.includes('it ');

  if (ind.includes('human resources')) {
    roleSubjects = [
      'Technical Recruiting', 'Sourcing & Talent Pipelines', 'Structured Interviewing',
      'Employer Branding', 'Candidate Experience', 'Compensation & Total Rewards',
      'HR Compliance & Labor Law', 'People Analytics & Metrics', 'Stakeholder Management',
    ];
  } else if (ind.includes('hospitality') || ind.includes('hotel') || ind.includes('tourism')) {
    roleSubjects = [
      'Hotel Operations & Front Office', 'Revenue Management (RevPAR & ADR)', 'Guest Experience & Service Recovery',
      'F&B Operations & Cost Control', 'P&L Management & Budgeting', 'Hospitality Leadership & Staffing',
      'Housekeeping & Quality Standards', 'Event & Banquet Management', 'Safety, Hygiene & Compliance',
    ];
  } else if (ind.includes('finance') || ind.includes('bank')) {
    roleSubjects = [
      'Financial Modeling', 'Valuation & DCF', 'Risk Management', 'Accounting & Financial Statements',
      'SQL & Quantitative Analytics', 'Market Microstructure', 'Derivatives & Fixed Income', 'Compliance & AML',
    ];
  } else if (ind.includes('health')) {
    roleSubjects = [
      'Health Informatics', 'Clinical Trials & GCP', 'EHR & HIPAA Compliance',
      'Healthcare Operations', 'Biostatistics', 'Patient Safety & Quality',
    ];
  } else if (ind.includes('marketing') || ind.includes('sales')) {
    roleSubjects = [
      'Go-To-Market Strategy', 'B2B Enterprise Sales', 'Growth & Funnel Metrics',
      'Product Positioning', 'SEO & Paid Acquisition', 'MEDDPICC & Discovery Calls', 'Customer Retention',
    ];
  } else if (ind.includes('consulting')) {
    roleSubjects = [
      'Case Frameworks & Profitability', 'Market Sizing & Guesstimates', 'Market Entry Strategy',
      'Operational Restructuring', 'Executive Synthesis', 'Data & Financial Analysis',
    ];
  } else if (ind.includes('retail') || ind.includes('ecommerce') || ind.includes('e-commerce')) {
    roleSubjects = [
      'Merchandising & Assortment', 'Inventory & Supply Chain', 'Store Operations & P&L',
      'Omnichannel & E-Commerce Growth', 'Customer Experience & Loyalty', 'Pricing & Promotions',
    ];
  } else if (ind.includes('education') || ind.includes('edtech')) {
    roleSubjects = [
      'Curriculum Design', 'Instructional Strategy', 'Learning Outcomes & Assessment',
      'Classroom & Cohort Management', 'EdTech & Student Engagement', 'Academic Leadership',
    ];
  } else if (ind.includes('legal')) {
    roleSubjects = [
      'Contract Drafting & Review', 'Corporate & Regulatory Compliance', 'Risk Assessment & Governance',
      'Intellectual Property', 'Dispute Resolution', 'Legal Research & Analysis',
    ];
  } else if (ind.includes('operations') || ind.includes('supply chain') || ind.includes('logistics') || ind.includes('manufacturing')) {
    roleSubjects = [
      'Supply Chain & Logistics', 'Inventory & Demand Planning', 'Lean & Six Sigma',
      'Vendor & Procurement Management', 'Quality Control & Safety', 'Process Optimization & KPIs',
    ];
  } else if (isTechIndustry && (/\b(ai|ml|genai|llm|nlp|scientist|rag)\b/.test(role) || /machine learning|artificial intelligence/.test(role))) {
    roleSubjects = [
      'LLMs & Transformers', 'RAG & Vector Search', 'Prompt Engineering', 'Python & FastAPI',
      'MLOps & Evaluation', 'Fine-Tuning (LoRA/QLoRA)', 'Agentic Workflows', 'Embeddings & Retrieval',
      'PyTorch & Deep Learning', 'NLP & Tokenization', 'AI Guardrails & Safety', 'System Design',
    ];
  } else if (isTechIndustry && /\b(frontend|react|ui|ux|web)\b|ui\/ux/.test(role)) {
    roleSubjects = [
      'React & State Management', 'TypeScript', 'JavaScript Internals', 'Web Performance',
      'Browser & DOM', 'CSS Architecture', 'Next.js & SSR', 'Accessibility (a11y)',
      'Frontend System Design', 'Testing (Vitest/Playwright)', 'REST & GraphQL',
    ];
  } else if (isTechIndustry && (/\b(devops|sre|cloud|platform)\b|site reliability/.test(role))) {
    roleSubjects = [
      'Kubernetes', 'Docker & Containers', 'CI/CD & GitHub Actions', 'Terraform & IaC',
      'AWS / GCP / Azure', 'Linux & Networking', 'Observability (Prometheus/Grafana)',
      'Ansible & Config Management', 'Helm & Service Mesh', 'Shell Scripting & Python',
      'DevSecOps & IAM', 'Load Balancing, DNS & TLS', 'Incident Response & SLAs',
    ];
  } else if (isTechIndustry && /\b(data|analytics|bi)\b/.test(role)) {
    roleSubjects = [
      'SQL & Query Optimization', 'Data Warehousing', 'ETL & ELT Pipelines', 'Apache Spark',
      'Kafka & Streaming', 'Python & Pandas', 'Data Modeling', 'dbt & Airflow',
      'Statistics & A/B Testing', 'NoSQL & Columnar DBs',
    ];
  } else if (isTechIndustry && /\b(security|cyber|infosec)\b/.test(role)) {
    roleSubjects = [
      'OWASP Top 10', 'IAM & OAuth2 / OIDC', 'Cryptography & TLS', 'Network Security',
      'Threat Modeling', 'Cloud Security', 'Kubernetes Security', 'SIEM & Incident Response',
    ];
  } else if (isTechIndustry && /\b(software|backend|full stack|architect|mobile|qa|sdet|developer|engineer|product)\b/.test(role)) {
    roleSubjects = [
      'System Design', 'Data Structures & Algorithms', 'Distributed Systems', 'Databases & SQL',
      'REST & GraphQL APIs', 'Concurrency & OS', 'Caching (Redis)', 'Message Queues (Kafka)',
      'Microservices', 'Testing & CI/CD', 'Design Patterns & OOP', 'Cloud Fundamentals',
    ];
  } else if (industryName) {
    roleSubjects = ['Core Domain Fundamentals', 'Operations & Strategy', 'Problem Solving', 'Leadership & Stakeholder Management', 'Case Studies'];
  }

  const seen = new Set<string>();
  const merged: string[] = [];
  for (const item of [...roleSubjects, ...categories.map((c) => c.name), ...profileSkills.slice(0, 4)]) {
    const clean = (item || '').trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      merged.push(clean);
    }
  }
  return merged.slice(0, 10);
}

export function getExtraTopicSuggestions(subject: string): string[] {
  const s = (subject || '').trim().toLowerCase();
  if (!s) return [];
  if (s.includes('docker') || s.includes('container')) {
    return [
      'Dockerfile Creation and Directives',
      'Multi-Stage Builds',
      'Image Layer Caching & Optimization',
      'Docker Networking and Port Mapping',
      'Volume Management and Persistence',
      'Docker Compose & Orchestration',
      'Container Security & Rootless Mode',
      'Container Runtime (containerd / cgroups)',
    ];
  }
  if (s.includes('kubernetes') || s.includes('k8s')) {
    return [
      'Pods, ReplicaSets & Deployments',
      'Services, Ingress & CoreDNS',
      'HPA, VPA & Cluster Autoscaling',
      'ConfigMaps, Secrets & RBAC',
      'StatefulSets & Persistent Volumes',
      'Resource Limits, QoS & Scheduling',
      'Liveness, Readiness & Startup Probes',
      'Helm Charts & Operators',
    ];
  }
  if (s.includes('system design') || s.includes('distributed')) {
    return [
      'Load Balancing & API Gateways',
      'Consistent Hashing & Sharding',
      'Caching Strategies (Redis / CDN)',
      'Rate Limiting (Token Bucket / Sliding Window)',
      'Message Queues & Kafka Event Streaming',
      'Replication, CAP Theorem & Consensus',
      'Database Indexing & Read Replicas',
      'Designing Real-Time Chat / Notifications',
    ];
  }
  if (s.includes('rag') || s.includes('llm') || s.includes('prompt')) {
    return [
      'Chunking Strategies & Overlap',
      'Hybrid Search (BM25 + Dense RRF)',
      'Cross-Encoder Reranking',
      'RAG Evaluation (Faithfulness & Recall)',
      'Prompt Injection & Guardrails',
      'Tool Calling & Agentic State Machines',
      'LoRA / QLoRA Fine-Tuning vs RAG',
      'KV-Caching & Latency Optimization',
    ];
  }
  if (s.includes('ci/cd') || s.includes('terraform')) {
    return [
      'Terraform State & Remote Backends',
      'Modules, Workspaces & Drift Detection',
      'Blue-Green & Canary Deployments',
      'GitHub Actions Matrix & Caching',
      'Secrets Management & OIDC Auth',
      'Rollback & Progressive Delivery',
    ];
  }
  if (s.includes('sql') || s.includes('database')) {
    return [
      'B-Tree vs LSM-Tree Indexing',
      'Query Execution Plans (EXPLAIN ANALYZE)',
      'ACID Transactions & Isolation Levels',
      'Window Functions & CTEs',
      'Partitioning, Sharding & Replication',
      'Connection Pooling & Deadlocks',
    ];
  }
  return [];
}

const DEFAULT_ROUNDS = ['Technical', 'System Design', 'Coding / DSA', 'Behavioral', 'HR', 'Managerial'];

export function getDynamicInterviewRounds(
  industryName?: string,
  roleTitle?: string,
  profilePreferredRounds: string[] = [],
): string[] {
  const ind = (industryName || '').trim().toLowerCase();
  const role = (roleTitle || '').trim().toLowerCase();

  let contextual: string[] = DEFAULT_ROUNDS;
  if (ind.includes('finance') || ind.includes('bank')) {
    contextual = [
      'Technical & Quantitative',
      'Financial Modeling & Valuation',
      'Case Study',
      'Market & Risk Analysis',
      'Behavioral',
      'Managerial',
      'HR',
    ];
  } else if (ind.includes('health')) {
    contextual = [
      'Domain & Clinical Knowledge',
      'Case Scenario',
      'Compliance & Regulatory',
      'Operations & Problem Solving',
      'Behavioral',
      'HR',
    ];
  } else if (ind.includes('hospitality') || ind.includes('hotel') || ind.includes('tourism')) {
    contextual = [
      'Operations & Guest Experience',
      'Revenue Management & P&L',
      'Situational & Service Recovery',
      'Leadership & Team Management',
      'Behavioral',
      'HR',
    ];
  } else if (ind.includes('human resources')) {
    contextual = [
      'Situational & Competency',
      'Stakeholder Management',
      'Policy & Compliance Case',
      'Talent Strategy',
      'Behavioral',
      'HR',
    ];
  } else if (ind.includes('marketing') || ind.includes('sales')) {
    contextual = [
      'Go-To-Market Case Study',
      'Mock Pitch / Roleplay',
      'Growth & Metrics Analysis',
      'Behavioral',
      'Managerial',
      'HR',
    ];
  } else if (ind.includes('consulting')) {
    contextual = [
      'Case Interview',
      'Market Sizing & Guesstimate',
      'Structured Problem Solving',
      'Behavioral / Fit',
      'Partner / Managerial',
    ];
  } else if (/\b(ai|ml|genai|llm|nlp|scientist|rag)\b/.test(role) || /machine learning|artificial intelligence/.test(role)) {
    contextual = [
      'Online Assessment (OA)',
      'Coding / DSA',
      'AI / ML System Design',
      'RAG & LLM Architecture',
      'ML Theory & Math',
      'Debugging & Code Review',
      'Behavioral',
      'Managerial',
      'HR',
    ];
  } else if (/\b(devops|sre|cloud|platform)\b|site reliability/.test(role)) {
    contextual = [
      'Online Assessment (OA)',
      'Linux & Troubleshooting',
      'Cloud & Infrastructure Design',
      'Kubernetes & CI/CD Deep Dive',
      'Incident Response & SRE',
      'Scripting & Automation',
      'Behavioral',
      'Managerial',
      'HR',
    ];
  } else if (ind.includes('information technology') || /\b(software|backend|frontend|full stack|data|security|qa|sdet|mobile|architect)\b/.test(role)) {
    contextual = [
      'Online Assessment (OA)',
      'Coding / DSA',
      'Technical',
      'Low-Level Design (LLD)',
      'System Design (HLD)',
      'Debugging & Code Review',
      'Behavioral',
      'Managerial',
      'HR',
    ];
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of [...profilePreferredRounds, ...contextual]) {
    const clean = (r || '').trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}
