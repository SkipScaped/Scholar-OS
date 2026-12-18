export type BenefitCategory = 'Developer' | 'Design & Productivity' | 'Cloud & AI' | 'Engineering & Math' | 'Media & Hardware';

export interface StudentBenefit {
  id: string;
  name: string;
  category: BenefitCategory;
  perk: string;
  eligibility: string;
  description: string;
  url: string;
}

export const STUDENT_BENEFIT_CATEGORIES: ReadonlyArray<BenefitCategory | 'All'> = [
  'All',
  'Developer',
  'Design & Productivity',
  'Cloud & AI',
  'Engineering & Math',
  'Media & Hardware',
];

export const STUDENT_BENEFITS: StudentBenefit[] = [
  {
    id: 'github-student-pack',
    name: 'GitHub Student Developer Pack',
    category: 'Developer',
    perk: 'Free GitHub Pro + Copilot + 80+ partner tools',
    eligibility: 'Age 13+ with school/university email or student ID',
    description: 'Includes GitHub Pro, Copilot Pro for students, free domain credits, cloud credits, Namecheap, DigitalOcean, Frontend Masters, and more.',
    url: 'https://education.github.com/pack',
  },
  {
    id: 'jetbrains-edu',
    name: 'JetBrains All Products Pack',
    category: 'Developer',
    perk: '100% Free annual license (renewable)',
    eligibility: 'Accredited university email, ISIC card, or GitHub Pack',
    description: 'Full access to IntelliJ IDEA Ultimate, PyCharm Professional, WebStorm, CLion, DataGrip, and GoLand for non-commercial learning.',
    url: 'https://www.jetbrains.com/community/education/',
  },
  {
    id: 'figma-edu',
    name: 'Figma Education Plan',
    category: 'Design & Productivity',
    perk: 'Free Professional Plan',
    eligibility: 'High school, university, or bootcamp students',
    description: 'Unlimited Figma design files, FigJam whiteboards, Figma Slides, team libraries, and Dev Mode.',
    url: 'https://www.figma.com/education/',
  },
  {
    id: 'notion-edu',
    name: 'Notion Plus for Education',
    category: 'Design & Productivity',
    perk: 'Free Plus Plan (single user)',
    eligibility: 'Verified university / college email address',
    description: 'Unlimited file uploads, 30-day page version history, and up to 100 guests for personal workspaces.',
    url: 'https://www.notion.so/product/notion-for-education',
  },
  {
    id: 'microsoft-365-edu',
    name: 'Microsoft 365 Education',
    category: 'Design & Productivity',
    perk: 'Free Office web apps (desktop if campus-licensed)',
    eligibility: 'Eligible school or university email',
    description: 'Word, Excel, PowerPoint, OneNote, Microsoft Teams, and OneDrive storage for coursework and theses.',
    url: 'https://www.microsoft.com/en-us/education/products/office',
  },
  {
    id: 'canva-edu',
    name: 'Canva for Education',
    category: 'Design & Productivity',
    perk: 'Free for K-12 & eligible campus accounts',
    eligibility: 'Verified K-12 teacher invite or participating university',
    description: 'Create presentations, lab posters, infographics, and group project slides with premium templates.',
    url: 'https://www.canva.com/education/',
  },
  {
    id: 'google-cloud-skills',
    name: 'Google Cloud & AI Student Hub',
    category: 'Cloud & AI',
    perk: 'Free learning paths & student programs',
    eligibility: 'University students worldwide',
    description: 'Hands-on cloud computing labs, certifications, and Google AI for Students offers where regionally available.',
    url: 'https://cloud.google.com/edu/students',
  },
  {
    id: 'aws-educate',
    name: 'AWS Educate',
    category: 'Cloud & AI',
    perk: 'Free self-paced labs (no credit card)',
    eligibility: 'Students & learners globally',
    description: 'Interactive cloud, Linux, database, and machine learning labs with verified digital badges.',
    url: 'https://aws.amazon.com/education/awseducate/',
  },
  {
    id: 'azure-students',
    name: 'Microsoft Azure for Students',
    category: 'Cloud & AI',
    perk: '$100 free cloud credit (12 months)',
    eligibility: 'Age 18+ university students (no credit card)',
    description: 'Deploy web apps, VMs, PostgreSQL databases, and AI services with $100 annual starter credit plus free-tier products.',
    url: 'https://azure.microsoft.com/en-us/free/students/',
  },
  {
    id: 'autodesk-edu',
    name: 'Autodesk Education Access',
    category: 'Engineering & Math',
    perk: 'Free 1-year renewable license',
    eligibility: 'Eligible high school & university students',
    description: 'AutoCAD, Fusion, Revit, Inventor, Maya, and 3ds Max for mechanical, civil, architecture, and 3D courses.',
    url: 'https://www.autodesk.com/education/edu-software/overview',
  },
  {
    id: 'matlab-campus',
    name: 'MATLAB & Simulink Student / Campus',
    category: 'Engineering & Math',
    perk: 'Free at participating universities or discounted',
    eligibility: 'University email check',
    description: 'Check if your university provides a campus-wide license for MATLAB, Simulink, and engineering toolboxes.',
    url: 'https://www.mathworks.com/academia/tah-support-program/eligibility.html',
  },
  {
    id: 'wolfram-student',
    name: 'Wolfram|Alpha & Mathematica Student',
    category: 'Engineering & Math',
    perk: 'Student discount & free campus access',
    eligibility: 'Verified student email or campus license',
    description: 'Step-by-step calculus, linear algebra, differential equations, and symbolic computation for STEM degrees.',
    url: 'https://www.wolfram.com/education/',
  },
  {
    id: 'overleaf-edu',
    name: 'Overleaf Academic & LaTeX',
    category: 'Engineering & Math',
    perk: 'Free / discounted institutional plans',
    eligibility: 'Participating university email',
    description: 'Collaborative online LaTeX editor for IEEE papers, physics lab reports, CVs, and dissertations.',
    url: 'https://www.overleaf.com/edu',
  },
  {
    id: 'apple-edu',
    name: 'Apple Education Pricing',
    category: 'Media & Hardware',
    perk: 'Education savings on Mac & iPad',
    eligibility: 'University students, newly accepted students & parents',
    description: 'Official discounted pricing on MacBook Air, MacBook Pro, iMac, and iPad in supported countries.',
    url: 'https://www.apple.com/edu-store/',
  },
  {
    id: 'spotify-student',
    name: 'Spotify Premium Student',
    category: 'Media & Hardware',
    perk: '~50% off monthly plan (SheerID)',
    eligibility: 'Accredited higher-education students',
    description: 'Ad-free music and study playlists at half the standard subscription rate in eligible countries.',
    url: 'https://www.spotify.com/student/',
  },
  {
    id: 'youtube-student',
    name: 'YouTube Premium Student',
    category: 'Media & Hardware',
    perk: 'Discounted ad-free lectures & YouTube Music',
    eligibility: 'Verified higher-education students',
    description: 'Watch MIT OCW, 3Blue1Brown, and exam revision playlists ad-free with offline downloads and background play.',
    url: 'https://www.youtube.com/premium/student',
  },
];
