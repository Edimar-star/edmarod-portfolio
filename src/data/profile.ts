export interface ExperienceEntry {
  company: string
  location: string
  role: string
  period: string
  accent: string
  highlights: string[]
  stack: string[]
}

export interface EducationEntry {
  institution: string
  location: string
  degree: string
  period: string
  honors: string
}

export interface CertificationEntry {
  issuer: string
  title: string
  year: string
}

export interface SkillGroup {
  category: string
  accent: string
  items: string[]
}

export const PROFILE = {
  fullName: 'Edilberto Mario Rodríguez Fontalvo',
  shortName: 'Edilberto Rodríguez',
  headline: 'Software Engineer · Backend, Enterprise ERP, Fintech & Cloud/Data Systems',
  location: 'Barranquilla, Colombia',
  email: 'edimarod@outlook.es',
  linkedin: 'https://www.linkedin.com/in/edilberto-rodriguez',
  github: 'https://github.com/Edimar-star',
  docsUrl: 'https://docs.edmarod.com',
  statusUrl: 'https://status.edmarod.com',
  summary:
    'Software Engineer with experience in backend development, enterprise applications, ERP systems, fintech integrations, and cloud-based data solutions. Skilled in Python, Django, JavaScript, and AWS, building REST APIs, automating industrial & financial workflows, and operating production cloud platforms.',
  languages: ['Spanish (Native)', 'English (B2)'],
  experience: [
    {
      company: 'Energía Solar',
      location: 'Barranquilla, Colombia',
      role: 'Junior Development Engineer',
      period: 'Jun 2026 – Present',
      accent: '#f59e0b',
      highlights: [
        'Contributed to the development and implementation of a new ERP system for Alutions, supporting the evolution of enterprise business processes.',
        'Developed and enhanced modules for inventory and material management, particularly for painting materials.',
        'Worked on foundry management modules covering the tracking and management of billets and casting processes.',
        'Implemented functionalities for production planning and other operational workflows.',
        'Contributed to the development of a quotation management platform (Quotes) to support commercial processes.',
      ],
      stack: ['ERP Systems', 'Backend Architecture', 'Inventory & Foundry', 'Production Planning', 'Quotes Platform'],
    },
    {
      company: 'Colurs',
      location: 'Barranquilla, Colombia',
      role: 'Backend Developer (Independent Project)',
      period: 'Dec 2025 – Jun 2026',
      accent: '#10b981',
      highlights: [
        'Implemented the Bre-B payment system integration (Passport Fintech), including QR generation, payment links, transaction validation, and expiration handling.',
        'Integrated Didit identity verification services for KYC processes.',
        'Developed the Bitso exchange integration for cryptocurrency transactions and conversion workflows.',
        'Designed backend services using Django REST Framework following layered architecture principles.',
      ],
      stack: ['Python', 'Django REST Framework', 'Bre-B / Passport Fintech', 'Didit KYC', 'Bitso Crypto API'],
    },
    {
      company: 'Independent Software Developer',
      location: 'Remote',
      role: 'Freelance / Personal Projects',
      period: 'Jan 2024 – Nov 2025',
      accent: '#ef5b3c',
      highlights: [
        'Built Python ETL pipelines to process wildfire, climate, and satellite vegetation (NDVI) datasets.',
        'Developed automated workflows for Excel data ingestion, metadata extraction, and transformation.',
        'Implemented machine learning pipelines on AWS using SageMaker, Step Functions, Lambda, and Terraform.',
        'Developed mobile applications using React Native with geolocation and route visualization features.',
      ],
      stack: ['Python', 'AWS SageMaker', 'Step Functions', 'Lambda', 'Terraform', 'React Native', 'DuckDB / Parquet'],
    },
    {
      company: 'Appalanca',
      location: 'Remote, Colombia',
      role: 'Junior Web Developer',
      period: 'Oct 2023 – Dec 2023',
      accent: '#3b82f6',
      highlights: [
        'Developed backend and frontend features for a marketplace platform using Django and MySQL.',
        'Implemented search and user management modules.',
      ],
      stack: ['Django', 'MySQL', 'JavaScript', 'Marketplace Search'],
    },
  ] as ExperienceEntry[],
  education: {
    institution: 'Universidad del Norte',
    location: 'Barranquilla, Colombia',
    degree: 'B.Sc. Systems and Computer Engineering',
    period: 'Jan 2020 – Mar 2025',
    honors: 'Progreso Combarranquilla Scholarship — Distinguished Student',
  } as EducationEntry,
  certifications: [
    { issuer: 'Google', title: 'Google Professional Certificate in Cybersecurity', year: '2025' },
    { issuer: 'EPAM Systems', title: 'Java Fundamentals, Databases, Web Programming', year: '2024' },
    { issuer: 'Oracle Next Education', title: 'Junior Programmer', year: '2023' },
  ] as CertificationEntry[],
  skills: [
    {
      category: 'Languages',
      accent: '#ef5b3c',
      items: ['Python', 'JavaScript', 'TypeScript', 'Java', 'SQL', 'C++', 'Bash'],
    },
    {
      category: 'Frameworks & Web',
      accent: '#10b981',
      items: ['Django', 'Django REST Framework', 'FastAPI', 'Flask', 'React', 'React Native', 'Node.js', 'Express', 'Spring Boot'],
    },
    {
      category: 'Cloud, Infra & DevOps',
      accent: '#0ea5e9',
      items: ['AWS Lambda', 'AWS S3', 'AWS Glue', 'Step Functions', 'SageMaker', 'Terraform', 'Docker', 'Cloudflare Edge', 'Coolify'],
    },
    {
      category: 'Data & Machine Learning',
      accent: '#f59e0b',
      items: ['DuckDB', 'Apache Parquet', 'Pandas', 'NumPy', 'Scikit-learn', 'PySpark', 'Matplotlib'],
    },
    {
      category: 'Databases & Realtime',
      accent: '#8b5cf6',
      items: ['PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'Socket.IO', 'Kong Gateway'],
    },
  ] as SkillGroup[],
}
