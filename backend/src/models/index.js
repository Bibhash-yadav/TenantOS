// Require every model so refs/populate always work.
module.exports = ['Plan', 'Counter', 'Tenant', 'User', 'Session', 'Department', 'Designation', 'Team', 'Attendance',
  'LeaveType', 'LeaveBalance', 'LeaveRequest', 'JobOpening', 'Candidate', 'Onboarding', 'SalaryStructure', 'Payslip',
  'Goal', 'Review', 'Document', 'ExitRequest', 'HRRequest', 'Project', 'Task', 'Announcement', 'Notification',
  'AuditLog', 'Invoice', 'SupportTicket', 'PlatformSetting', 'Branch', 'Conversation', 'Message', 'PayrollAdjustment', 'Recognition', 'Asset', 'Expense', 'Course', 'Enrollment', 'TimeEntry', 'WorkflowRule', 'ApiKey', 'Webhook', 'PendingRegistration'].reduce((o, n) => { o[n] = require('./' + n); return o; }, {});
