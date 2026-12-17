// Defaults seeded into each newly registered company (all editable afterwards).
const L = { TOP: 'Top Management', SENIOR: 'Senior Management', MIDDLE: 'Middle Management', TEAM: 'Team Management', EMP: 'Employee Level' };
const list = (level, names, start) => names.map((name, i) => ({ name, level, rank: start + i }));

exports.designations = [
  ...list(L.TOP, ['CEO - Chief Executive Officer', 'Managing Director (MD)', 'President', 'COO - Chief Operating Officer', 'CTO - Chief Technology Officer', 'CFO - Chief Financial Officer', 'CHRO - Chief Human Resources Officer', 'CIO - Chief Information Officer'], 1),
  ...list(L.SENIOR, ['Vice President (VP)', 'Director', 'General Manager (GM)', 'Deputy General Manager (DGM)', 'Assistant General Manager (AGM)', 'Senior Manager'], 9),
  ...list(L.MIDDLE, ['Department Head (HOD)', 'Department Manager', 'HR Manager', 'Project Manager', 'Operations Manager', 'Finance Manager', 'IT Manager', 'Marketing Manager', 'Sales Manager'], 15),
  ...list(L.TEAM, ['Team Leader', 'Technical Lead', 'Team Manager', 'Assistant Team Leader', 'Supervisor', 'Project Coordinator'], 24),
  ...list(L.EMP, ['Senior Software Developer', 'Software Developer', 'Junior Software Developer', 'Frontend Developer', 'Backend Developer', 'Full Stack Developer', 'UI/UX Designer', 'QA Engineer', 'DevOps Engineer', 'System Administrator', 'Data Analyst', 'Business Analyst', 'HR Executive', 'Accountant', 'Marketing Executive', 'Sales Executive', 'Customer Support Executive', 'Office Administrator', 'Associate', 'Trainee', 'Intern'], 30),
];

exports.departments = [
  'Human Resources (HR)', 'Information Technology (IT)', 'Software Development', 'Finance and Accounts', 'Marketing',
  'Sales', 'Operations', 'Customer Support', 'Research and Development (R&D)', 'Administration', 'Legal Department',
  'Quality Assurance (QA)', 'Cybersecurity', 'Business Development',
].map((name) => ({ name }));

exports.leaveTypes = [
  { name: 'Casual Leave', code: 'CL', daysPerYear: 12, paid: true },
  { name: 'Sick Leave', code: 'SL', daysPerYear: 10, paid: true },
  { name: 'Earned Leave', code: 'EL', daysPerYear: 15, paid: true },
  { name: 'Unpaid Leave', code: 'LWP', daysPerYear: 365, paid: false },
];

exports.onboardingChecklist = [
  'Collect ID proof and address proof', 'Collect educational certificates', 'Sign offer letter and joining form',
  'Assign department, designation and reporting manager', 'Create company email and system access',
  'Share joining instructions and company policies', 'Introduce to team',
];
