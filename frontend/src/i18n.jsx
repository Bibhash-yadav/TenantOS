import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef
} from 'react';
import { EXTRA } from './i18n.extra.js';

/* =========================================================
   LANGUAGE CONFIGURATION
========================================================= */

export const LANGS = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' }
];

const STORAGE_KEY = 'tos_lang';

const isBrowser = typeof window !== 'undefined';

const getSavedLanguage = () => {
  if (!isBrowser) return 'en';

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return LANGS.some((l) => l.code === saved) ? saved : 'en';
  } catch {
    return 'en';
  }
};

/* =========================================================
   TRANSLATIONS
   English is the fallback language.
========================================================= */

const D = {
  hi: {
    /* General */
    'Dashboard': 'डैशबोर्ड',
    'Home': 'होम',
    'Work': 'कार्य',
    'My space': 'मेरा स्थान',
    'Organization': 'संगठन',
    'Administration': 'प्रशासन',
    'Overview': 'अवलोकन',
    'Welcome': 'स्वागत है',
    'Good morning': 'सुप्रभात',
    'Good afternoon': 'नमस्कार',
    'Good evening': 'शुभ संध्या',
    'My Portal': 'मेरा पोर्टल',
    'Workspace': 'कार्यस्थान',
    'Quick Actions': 'त्वरित कार्य',
    'Recent Activity': 'हाल की गतिविधि',
    'Quick Overview': 'त्वरित अवलोकन',
    'View all': 'सभी देखें',
    'View details': 'विवरण देखें',
    'See more': 'और देखें',
    'Show less': 'कम दिखाएं',
    'No data available': 'कोई डेटा उपलब्ध नहीं है',
    'No records found': 'कोई रिकॉर्ड नहीं मिला',
    'No results found': 'कोई परिणाम नहीं मिला',
    'Loading...': 'लोड हो रहा है...',
    'Please wait...': 'कृपया प्रतीक्षा करें...',
    'Something went wrong': 'कुछ गलत हुआ',
    'Try again': 'पुनः प्रयास करें',
    'Refresh': 'रिफ्रेश करें',

    /* Navigation */
    'Tasks': 'कार्य सूची',
    'My Tasks': 'मेरे कार्य',
    'Projects': 'परियोजनाएँ',
    'My Profile': 'मेरी प्रोफ़ाइल',
    'Attendance': 'उपस्थिति',
    'Leave': 'अवकाश',
    'Payslips': 'वेतन पर्ची',
    'Performance': 'प्रदर्शन',
    'Documents': 'दस्तावेज़',
    'Announcements': 'घोषणाएँ',
    'Helpdesk': 'हेल्पडेस्क',
    'Resignation': 'इस्तीफ़ा',
    'Org Chart': 'संगठन चार्ट',
    'Departments': 'विभाग',
    'Designations': 'पदनाम',
    'Employees': 'कर्मचारी',
    'Onboarding': 'ऑनबोर्डिंग',
    'Recruitment': 'भर्ती',
    'Payroll': 'वेतन प्रबंधन',
    'Reports': 'रिपोर्ट',
    'Roles & Access': 'भूमिकाएँ और पहुँच',
    'Company Settings': 'कंपनी सेटिंग्स',
    'Subscription': 'सदस्यता',
    'Support': 'सहायता',
    'Audit Logs': 'ऑडिट लॉग',
    'Messages': 'संदेश',
    'AI Assistant': 'एआई सहायक',
    'Analytics': 'विश्लेषण',
    'Assets': 'संपत्ति',
    'Expenses': 'खर्च',
    'Learning': 'प्रशिक्षण',
    'Recognition': 'सराहना',
    'Branches': 'शाखाएँ',
    'Workflows': 'वर्कफ़्लो',
    'Integrations': 'एकीकरण',
    'Timesheets': 'टाइमशीट',
    'Calendar': 'कैलेंडर',
    'Workload': 'कार्यभार',
    'Settings': 'सेटिंग्स',
    'Preferences': 'प्राथमिकताएँ',
    'Language': 'भाषा',
    'Notifications': 'सूचनाएँ',
    'Team Management': 'टीम प्रबंधन',
    'My Team': 'मेरी टीम',
    'Teams': 'टीमें',
    'Incoming Tasks': 'आने वाले कार्य',
    'Received Tasks': 'प्राप्त कार्य',
    'Employee': 'कर्मचारी',

    /* Common actions */
    'Save': 'सहेजें',
    'Save changes': 'बदलाव सहेजें',
    'Cancel': 'रद्द करें',
    'Create': 'बनाएं',
    'Create new': 'नया बनाएं',
    'Add': 'जोड़ें',
    'Add new': 'नया जोड़ें',
    'Edit': 'संपादित करें',
    'Update': 'अपडेट करें',
    'Delete': 'हटाएं',
    'Remove': 'निकालें',
    'Submit': 'जमा करें',
    'Confirm': 'पुष्टि करें',
    'Close': 'बंद करें',
    'Back': 'वापस',
    'Next': 'अगला',
    'Previous': 'पिछला',
    'Continue': 'जारी रखें',
    'Search': 'खोजें',
    'Filter': 'फ़िल्टर',
    'Sort': 'क्रमबद्ध करें',
    'Export': 'निर्यात करें',
    'Download': 'डाउनलोड करें',
    'Upload': 'अपलोड करें',
    'Print': 'प्रिंट करें',
    'Apply': 'लागू करें',
    'Reset': 'रीसेट करें',
    'Clear': 'साफ़ करें',
    'Select': 'चुनें',
    'Select all': 'सभी चुनें',
    'Actions': 'कार्य',
    'More': 'और',
    'More options': 'अधिक विकल्प',
    'Sign in': 'साइन इन करें',
    'Sign out': 'साइन आउट करें',
    'Log in': 'लॉग इन करें',
    'Log out': 'लॉग आउट करें',
    'Register': 'पंजीकरण करें',
    'Create account': 'खाता बनाएं',

    /* Forms and tables */
    'Name': 'नाम',
    'Full name': 'पूरा नाम',
    'First name': 'पहला नाम',
    'Last name': 'अंतिम नाम',
    'Email': 'ईमेल',
    'Phone': 'फ़ोन',
    'Mobile': 'मोबाइल',
    'Address': 'पता',
    'Date': 'तारीख',
    'Time': 'समय',
    'Amount': 'राशि',
    'Price': 'कीमत',
    'Status': 'स्थिति',
    'Priority': 'प्राथमिकता',
    'Category': 'श्रेणी',
    'Subject': 'विषय',
    'Description': 'विवरण',
    'Details': 'विवरण',
    'Title': 'शीर्षक',
    'Type': 'प्रकार',
    'Role': 'भूमिका',
    'Department': 'विभाग',
    'Designation': 'पदनाम',
    'Manager': 'प्रबंधक',
    'Team': 'टीम',
    'Members': 'सदस्य',
    'Assigned to': 'सौंपा गया',
    'Created by': 'द्वारा बनाया गया',
    'Created at': 'बनाया गया',
    'Updated at': 'अपडेट किया गया',
    'Start date': 'प्रारंभ तिथि',
    'End date': 'समाप्ति तिथि',
    'Due date': 'अंतिम तिथि',
    'From': 'से',
    'To': 'तक',
    'Notes': 'टिप्पणियाँ',
    'Comments': 'टिप्पणियाँ',
    'Attachments': 'संलग्नक',
    'Search...': 'खोजें...',
    'Search here...': 'यहाँ खोजें...',
    'Enter name': 'नाम दर्ज करें',
    'Enter email': 'ईमेल दर्ज करें',
    'Enter description': 'विवरण दर्ज करें',
    'Select date': 'तारीख चुनें',
    'Select status': 'स्थिति चुनें',
    'Select department': 'विभाग चुनें',
    'Select employee': 'कर्मचारी चुनें',

    /* Dashboard statistics */
    'Total Employees': 'कुल कर्मचारी',
    'Active Employees': 'सक्रिय कर्मचारी',
    'Total Tasks': 'कुल कार्य',
    'Completed Tasks': 'पूर्ण कार्य',
    'Pending Tasks': 'लंबित कार्य',
    'In Progress': 'प्रगति पर',
    'Pending': 'लंबित',
    'Completed': 'पूर्ण',
    'Approved': 'स्वीकृत',
    'Rejected': 'अस्वीकृत',
    'Active': 'सक्रिय',
    'Inactive': 'निष्क्रिय',
    'Total Projects': 'कुल परियोजनाएँ',
    'Total Departments': 'कुल विभाग',
    'Present Today': 'आज उपस्थित',
    'Absent Today': 'आज अनुपस्थित',
    'On Leave': 'अवकाश पर',
    'Total Revenue': 'कुल राजस्व',
    'Monthly Overview': 'मासिक अवलोकन',
    'Weekly Overview': 'साप्ताहिक अवलोकन',
    'This Month': 'इस महीने',
    'This Week': 'इस सप्ताह',
    'Today': 'आज',
    'Yesterday': 'कल',
    'Last 7 days': 'पिछले 7 दिन',
    'Last 30 days': 'पिछले 30 दिन',

    /* Attendance */
    'Check in': 'चेक इन',
    'Check out': 'चेक आउट',
    'Start break': 'ब्रेक शुरू करें',
    'End break': 'ब्रेक समाप्त करें',
    'Work from home': 'घर से काम',
    'Office': 'कार्यालय',
    'Present': 'उपस्थित',
    'Absent': 'अनुपस्थित',
    'Late': 'देर से',
    'Half day': 'आधा दिन',
    'Working hours': 'कार्य घंटे',
    'Break duration': 'ब्रेक अवधि',
    'Attendance history': 'उपस्थिति इतिहास',
    'Attendance summary': 'उपस्थिति सारांश',

    /* Leave */
    'Leave balance': 'अवकाश शेष',
    'Leave request': 'अवकाश अनुरोध',
    'Apply for leave': 'अवकाश के लिए आवेदन करें',
    'Leave type': 'अवकाश प्रकार',
    'Leave reason': 'अवकाश का कारण',
    'Leave history': 'अवकाश इतिहास',
    'Casual Leave': 'आकस्मिक अवकाश',
    'Sick Leave': 'बीमारी अवकाश',
    'Earned Leave': 'अर्जित अवकाश',
    'Annual Leave': 'वार्षिक अवकाश',
    'Maternity Leave': 'मातृत्व अवकाश',
    'Paternity Leave': 'पितृत्व अवकाश',
    'Approve': 'स्वीकृत करें',
    'Reject': 'अस्वीकार करें',

    /* Tasks and projects */
    'My work': 'मेरा कार्य',
    'Task details': 'कार्य विवरण',
    'New task': 'नया कार्य',
    'Create task': 'कार्य बनाएं',
    'Edit task': 'कार्य संपादित करें',
    'Task title': 'कार्य शीर्षक',
    'Task description': 'कार्य विवरण',
    'Task status': 'कार्य स्थिति',
    'Assigned tasks': 'सौंपे गए कार्य',
    'Unassigned': 'असाइन नहीं किया गया',
    'To Do': 'करना है',
    'In Progress': 'प्रगति पर',
    'Review': 'समीक्षा',
    'Done': 'पूर्ण',
    'Kanban': 'कानबन',
    'Gantt': 'गैंट',
    'Milestones': 'मील के पत्थर',
    'Project overview': 'परियोजना अवलोकन',
    'Project details': 'परियोजना विवरण',
    'Project name': 'परियोजना का नाम',
    'Project manager': 'परियोजना प्रबंधक',
    'Budget': 'बजट',
    'Deadline': 'समय सीमा',

    /* Payroll */
    'Payroll overview': 'वेतन अवलोकन',
    'Salary': 'वेतन',
    'Basic salary': 'मूल वेतन',
    'Net salary': 'शुद्ध वेतन',
    'Gross salary': 'कुल वेतन',
    'Deductions': 'कटौतियाँ',
    'Allowances': 'भत्ते',
    'Bonus': 'बोनस',
    'Payslip': 'वेतन पर्ची',
    'Generate payslip': 'वेतन पर्ची बनाएं',
    'Payment date': 'भुगतान तिथि',
    'Payment status': 'भुगतान स्थिति',

    /* HR and employees */
    'Employee details': 'कर्मचारी विवरण',
    'Employee ID': 'कर्मचारी आईडी',
    'Joining date': 'कार्यग्रहण तिथि',
    'Employment type': 'रोजगार प्रकार',
    'Full time': 'पूर्णकालिक',
    'Part time': 'अंशकालिक',
    'Contract': 'अनुबंध',
    'Probation': 'परिवीक्षा',
    'Notice period': 'नोटिस अवधि',
    'Personal information': 'व्यक्तिगत जानकारी',
    'Work information': 'कार्य संबंधी जानकारी',
    'Emergency contact': 'आपातकालीन संपर्क',
    'Onboarding checklist': 'ऑनबोर्डिंग चेकलिस्ट',

    /* Communication */
    'Messages': 'संदेश',
    'New message': 'नया संदेश',
    'Send message': 'संदेश भेजें',
    'Type a message...': 'संदेश लिखें...',
    'No messages yet': 'अभी कोई संदेश नहीं',
    'Online': 'ऑनलाइन',
    'Offline': 'ऑफ़लाइन',
    'Announcements': 'घोषणाएँ',
    'New announcement': 'नई घोषणा',
    'Send': 'भेजें',

    /* Settings */
    'Settings': 'सेटिंग्स',
    'General settings': 'सामान्य सेटिंग्स',
    'Account settings': 'खाता सेटिंग्स',
    'Profile settings': 'प्रोफ़ाइल सेटिंग्स',
    'Security': 'सुरक्षा',
    'Privacy': 'गोपनीयता',
    'Preferences': 'प्राथमिकताएँ',
    'Language': 'भाषा',
    'Choose language': 'भाषा चुनें',
    'English': 'अंग्रेज़ी',
    'Hindi': 'हिन्दी',
    'Kannada': 'कन्नड़',
    'Notifications': 'सूचनाएँ',
    'Email notifications': 'ईमेल सूचनाएँ',
    'Save preferences': 'प्राथमिकताएँ सहेजें',

    /* Authentication */
    'Password': 'पासवर्ड',
    'Current password': 'वर्तमान पासवर्ड',
    'New password': 'नया पासवर्ड',
    'Confirm password': 'पासवर्ड की पुष्टि करें',
    'Forgot password?': 'पासवर्ड भूल गए?',
    'Reset password': 'पासवर्ड रीसेट करें',
    'Change password': 'पासवर्ड बदलें',
    'Remember me': 'मुझे याद रखें',

    /* Support and AI */
    'Support': 'सहायता',
    'Help': 'मदद',
    'Help center': 'सहायता केंद्र',
    'New ticket': 'नया टिकट',
    'My tickets': 'मेरे टिकट',
    'Ticket details': 'टिकट विवरण',
    'Priority': 'प्राथमिकता',
    'AI Assistant': 'एआई सहायक',
    'Ask anything': 'कुछ भी पूछें',
    'Generate': 'बनाएं',
    'Copy': 'कॉपी करें',
    'Copied': 'कॉपी किया गया',

    /* Miscellaneous */
    'Install app': 'ऐप इंस्टॉल करें',
    'Leaderboard': 'लीडरबोर्ड',
    'Recognition': 'सराहना',
    'Timesheets': 'टाइमशीट',
    'Workload': 'कार्यभार',
    'Branches': 'शाखाएँ',
    'Workflows': 'वर्कफ़्लो',
    'Integrations': 'एकीकरण',
    'Assets': 'संपत्ति',
    'Expenses': 'खर्च',
    'Learning': 'प्रशिक्षण',
    'My Team': 'मेरी टीम',
    'Teams': 'टीमें',
    'Incoming Tasks': 'आने वाले कार्य',
    'Received Tasks': 'प्राप्त कार्य'
  },

  kn: {
    /* General */
    'Dashboard': 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    'Home': 'ಮುಖಪುಟ',
    'Work': 'ಕೆಲಸ',
    'My space': 'ನನ್ನ ಸ್ಥಳ',
    'Organization': 'ಸಂಸ್ಥೆ',
    'Administration': 'ಆಡಳಿತ',
    'Overview': 'ಅವಲೋಕನ',
    'Welcome': 'ಸ್ವಾಗತ',
    'Good morning': 'ಶುಭೋದಯ',
    'Good afternoon': 'ಶುಭ ಮಧ್ಯಾಹ್ನ',
    'Good evening': 'ಶುಭ ಸಂಜೆ',
    'My Portal': 'ನನ್ನ ಪೋರ್ಟಲ್',
    'Workspace': 'ಕಾರ್ಯಸ್ಥಳ',
    'Quick Actions': 'ತ್ವರಿತ ಕಾರ್ಯಗಳು',
    'Recent Activity': 'ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆ',
    'Quick Overview': 'ತ್ವರಿತ ಅವಲೋಕನ',
    'View all': 'ಎಲ್ಲವನ್ನೂ ವೀಕ್ಷಿಸಿ',
    'View details': 'ವಿವರಗಳನ್ನು ವೀಕ್ಷಿಸಿ',
    'See more': 'ಇನ್ನಷ್ಟು ನೋಡಿ',
    'Show less': 'ಕಡಿಮೆ ತೋರಿಸಿ',
    'No data available': 'ಯಾವುದೇ ಡೇಟಾ ಲಭ್ಯವಿಲ್ಲ',
    'No records found': 'ಯಾವುದೇ ದಾಖಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ',
    'No results found': 'ಯಾವುದೇ ಫಲಿತಾಂಶಗಳು ಕಂಡುಬಂದಿಲ್ಲ',
    'Loading...': 'ಲೋಡ್ ಆಗುತ್ತಿದೆ...',
    'Please wait...': 'ದಯವಿಟ್ಟು ಕಾಯಿರಿ...',
    'Something went wrong': 'ಏನೋ ತಪ್ಪಾಗಿದೆ',
    'Try again': 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
    'Refresh': 'ರಿಫ್ರೆಶ್ ಮಾಡಿ',

    /* Navigation */
    'Tasks': 'ಕಾರ್ಯಗಳು',
    'My Tasks': 'ನನ್ನ ಕಾರ್ಯಗಳು',
    'Projects': 'ಯೋಜನೆಗಳು',
    'My Profile': 'ನನ್ನ ಪ್ರೊಫೈಲ್',
    'Attendance': 'ಹಾಜರಾತಿ',
    'Leave': 'ರಜೆ',
    'Payslips': 'ವೇತನ ಚೀಟಿಗಳು',
    'Performance': 'ಕಾರ್ಯಕ್ಷಮತೆ',
    'Documents': 'ದಾಖಲೆಗಳು',
    'Announcements': 'ಪ್ರಕಟಣೆಗಳು',
    'Helpdesk': 'ಸಹಾಯ ಕೇಂದ್ರ',
    'Resignation': 'ರಾಜೀನಾಮೆ',
    'Org Chart': 'ಸಂಸ್ಥೆಯ ಚಾರ್ಟ್',
    'Departments': 'ವಿಭಾಗಗಳು',
    'Designations': 'ಹುದ್ದೆಗಳು',
    'Employees': 'ಉದ್ಯೋಗಿಗಳು',
    'Onboarding': 'ಆನ್‌ಬೋರ್ಡಿಂಗ್',
    'Recruitment': 'ನೇಮಕಾತಿ',
    'Payroll': 'ವೇತನ ಪಟ್ಟಿ',
    'Reports': 'ವರದಿಗಳು',
    'Roles & Access': 'ಪಾತ್ರಗಳು ಮತ್ತು ಪ್ರವೇಶ',
    'Company Settings': 'ಕಂಪನಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    'Subscription': 'ಚಂದಾದಾರಿಕೆ',
    'Support': 'ಬೆಂಬಲ',
    'Audit Logs': 'ಆಡಿಟ್ ದಾಖಲೆಗಳು',
    'Messages': 'ಸಂದೇಶಗಳು',
    'AI Assistant': 'ಎಐ ಸಹಾಯಕ',
    'Analytics': 'ವಿಶ್ಲೇಷಣೆ',
    'Assets': 'ಸ್ವತ್ತುಗಳು',
    'Expenses': 'ವೆಚ್ಚಗಳು',
    'Learning': 'ಕಲಿಕೆ',
    'Recognition': 'ಮನ್ನಣೆ',
    'Branches': 'ಶಾಖೆಗಳು',
    'Workflows': 'ವರ್ಕ್‌ಫ್ಲೋಗಳು',
    'Integrations': 'ಸಂಯೋಜನೆಗಳು',
    'Timesheets': 'ಟೈಮ್‌ಶೀಟ್‌ಗಳು',
    'Calendar': 'ಕ್ಯಾಲೆಂಡರ್',
    'Workload': 'ಕೆಲಸದ ಹೊರೆ',
    'Settings': 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    'Preferences': 'ಆದ್ಯತೆಗಳು',
    'Language': 'ಭಾಷೆ',
    'Notifications': 'ಅಧಿಸೂಚನೆಗಳು',
    'Team Management': 'ತಂಡ ನಿರ್ವಹಣೆ',
    'My Team': 'ನನ್ನ ತಂಡ',
    'Teams': 'ತಂಡಗಳು',
    'Incoming Tasks': 'ಒಳಬರುವ ಕಾರ್ಯಗಳು',
    'Received Tasks': 'ಸ್ವೀಕರಿಸಿದ ಕಾರ್ಯಗಳು',
    'Employee': 'ಉದ್ಯೋಗಿ',

    /* Common actions */
    'Save': 'ಉಳಿಸಿ',
    'Save changes': 'ಬದಲಾವಣೆಗಳನ್ನು ಉಳಿಸಿ',
    'Cancel': 'ರದ್ದುಮಾಡಿ',
    'Create': 'ರಚಿಸಿ',
    'Create new': 'ಹೊಸದನ್ನು ರಚಿಸಿ',
    'Add': 'ಸೇರಿಸಿ',
    'Add new': 'ಹೊಸದನ್ನು ಸೇರಿಸಿ',
    'Edit': 'ತಿದ್ದುಪಡಿ ಮಾಡಿ',
    'Update': 'ನವೀಕರಿಸಿ',
    'Delete': 'ಅಳಿಸಿ',
    'Remove': 'ತೆಗೆದುಹಾಕಿ',
    'Submit': 'ಸಲ್ಲಿಸಿ',
    'Confirm': 'ದೃಢೀಕರಿಸಿ',
    'Close': 'ಮುಚ್ಚಿ',
    'Back': 'ಹಿಂದೆ',
    'Next': 'ಮುಂದೆ',
    'Previous': 'ಹಿಂದಿನದು',
    'Continue': 'ಮುಂದುವರಿಸಿ',
    'Search': 'ಹುಡುಕಿ',
    'Filter': 'ಫಿಲ್ಟರ್',
    'Sort': 'ವಿಂಗಡಿಸಿ',
    'Export': 'ರಫ್ತು ಮಾಡಿ',
    'Download': 'ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    'Upload': 'ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    'Print': 'ಮುದ್ರಿಸಿ',
    'Apply': 'ಅನ್ವಯಿಸಿ',
    'Reset': 'ಮರುಹೊಂದಿಸಿ',
    'Clear': 'ತೆರವುಗೊಳಿಸಿ',
    'Select': 'ಆಯ್ಕೆಮಾಡಿ',
    'Select all': 'ಎಲ್ಲವನ್ನೂ ಆಯ್ಕೆಮಾಡಿ',
    'Actions': 'ಕ್ರಿಯೆಗಳು',
    'More': 'ಇನ್ನಷ್ಟು',
    'More options': 'ಹೆಚ್ಚಿನ ಆಯ್ಕೆಗಳು',
    'Sign in': 'ಸೈನ್ ಇನ್',
    'Sign out': 'ಸೈನ್ ಔಟ್',
    'Log in': 'ಲಾಗಿನ್',
    'Log out': 'ಲಾಗ್ ಔಟ್',
    'Register': 'ನೋಂದಾಯಿಸಿ',
    'Create account': 'ಖಾತೆ ರಚಿಸಿ',

    /* Forms and tables */
    'Name': 'ಹೆಸರು',
    'Full name': 'ಪೂರ್ಣ ಹೆಸರು',
    'First name': 'ಮೊದಲ ಹೆಸರು',
    'Last name': 'ಕೊನೆಯ ಹೆಸರು',
    'Email': 'ಇಮೇಲ್',
    'Phone': 'ಫೋನ್',
    'Mobile': 'ಮೊಬೈಲ್',
    'Address': 'ವಿಳಾಸ',
    'Date': 'ದಿನಾಂಕ',
    'Time': 'ಸಮಯ',
    'Amount': 'ಮೊತ್ತ',
    'Price': 'ಬೆಲೆ',
    'Status': 'ಸ್ಥಿತಿ',
    'Priority': 'ಆದ್ಯತೆ',
    'Category': 'ವರ್ಗ',
    'Subject': 'ವಿಷಯ',
    'Description': 'ವಿವರಣೆ',
    'Details': 'ವಿವರಗಳು',
    'Title': 'ಶೀರ್ಷಿಕೆ',
    'Type': 'ಪ್ರಕಾರ',
    'Role': 'ಪಾತ್ರ',
    'Department': 'ವಿಭಾಗ',
    'Designation': 'ಹುದ್ದೆ',
    'Manager': 'ವ್ಯವಸ್ಥಾಪಕ',
    'Team': 'ತಂಡ',
    'Members': 'ಸದಸ್ಯರು',
    'Assigned to': 'ನಿಯೋಜಿಸಲಾಗಿದೆ',
    'Created by': 'ರಚಿಸಿದವರು',
    'Created at': 'ರಚಿಸಿದ ಸಮಯ',
    'Updated at': 'ನವೀಕರಿಸಿದ ಸಮಯ',
    'Start date': 'ಪ್ರಾರಂಭ ದಿನಾಂಕ',
    'End date': 'ಮುಕ್ತಾಯ ದಿನಾಂಕ',
    'Due date': 'ಕೊನೆಯ ದಿನಾಂಕ',
    'From': 'ಇಂದ',
    'To': 'ಗೆ',
    'Notes': 'ಟಿಪ್ಪಣಿಗಳು',
    'Comments': 'ಕಾಮೆಂಟ್‌ಗಳು',
    'Attachments': 'ಲಗತ್ತುಗಳು',
    'Search...': 'ಹುಡುಕಿ...',
    'Search here...': 'ಇಲ್ಲಿ ಹುಡುಕಿ...',
    'Enter name': 'ಹೆಸರನ್ನು ನಮೂದಿಸಿ',
    'Enter email': 'ಇಮೇಲ್ ನಮೂದಿಸಿ',
    'Enter description': 'ವಿವರಣೆಯನ್ನು ನಮೂದಿಸಿ',
    'Select date': 'ದಿನಾಂಕ ಆಯ್ಕೆಮಾಡಿ',
    'Select status': 'ಸ್ಥಿತಿ ಆಯ್ಕೆಮಾಡಿ',
    'Select department': 'ವಿಭಾಗ ಆಯ್ಕೆಮಾಡಿ',
    'Select employee': 'ಉದ್ಯೋಗಿಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',

    /* Dashboard statistics */
    'Total Employees': 'ಒಟ್ಟು ಉದ್ಯೋಗಿಗಳು',
    'Active Employees': 'ಸಕ್ರಿಯ ಉದ್ಯೋಗಿಗಳು',
    'Total Tasks': 'ಒಟ್ಟು ಕಾರ್ಯಗಳು',
    'Completed Tasks': 'ಪೂರ್ಣಗೊಂಡ ಕಾರ್ಯಗಳು',
    'Pending Tasks': 'ಬಾಕಿ ಇರುವ ಕಾರ್ಯಗಳು',
    'In Progress': 'ಪ್ರಗತಿಯಲ್ಲಿದೆ',
    'Pending': 'ಬಾಕಿ ಇದೆ',
    'Completed': 'ಪೂರ್ಣಗೊಂಡಿದೆ',
    'Approved': 'ಅನುಮೋದಿಸಲಾಗಿದೆ',
    'Rejected': 'ತಿರಸ್ಕರಿಸಲಾಗಿದೆ',
    'Active': 'ಸಕ್ರಿಯ',
    'Inactive': 'ನಿಷ್ಕ್ರಿಯ',
    'Total Projects': 'ಒಟ್ಟು ಯೋಜನೆಗಳು',
    'Total Departments': 'ಒಟ್ಟು ವಿಭಾಗಗಳು',
    'Present Today': 'ಇಂದು ಹಾಜರಿರುವವರು',
    'Absent Today': 'ಇಂದು ಗೈರುಹಾಜರಾದವರು',
    'On Leave': 'ರಜೆಯಲ್ಲಿದ್ದಾರೆ',
    'Total Revenue': 'ಒಟ್ಟು ಆದಾಯ',
    'Monthly Overview': 'ಮಾಸಿಕ ಅವಲೋಕನ',
    'Weekly Overview': 'ವಾರದ ಅವಲೋಕನ',
    'This Month': 'ಈ ತಿಂಗಳು',
    'This Week': 'ಈ ವಾರ',
    'Today': 'ಇಂದು',
    'Yesterday': 'ನಿನ್ನೆ',
    'Last 7 days': 'ಕಳೆದ 7 ದಿನಗಳು',
    'Last 30 days': 'ಕಳೆದ 30 ದಿನಗಳು',

    /* Attendance */
    'Check in': 'ಚೆಕ್ ಇನ್',
    'Check out': 'ಚೆಕ್ ಔಟ್',
    'Start break': 'ವಿರಾಮ ಪ್ರಾರಂಭಿಸಿ',
    'End break': 'ವಿರಾಮ ಮುಗಿಸಿ',
    'Work from home': 'ಮನೆಯಿಂದ ಕೆಲಸ',
    'Office': 'ಕಚೇರಿ',
    'Present': 'ಹಾಜರು',
    'Absent': 'ಗೈರುಹಾಜರು',
    'Late': 'ತಡವಾಗಿ',
    'Half day': 'ಅರ್ಧ ದಿನ',
    'Working hours': 'ಕೆಲಸದ ಗಂಟೆಗಳು',
    'Break duration': 'ವಿರಾಮದ ಅವಧಿ',
    'Attendance history': 'ಹಾಜರಾತಿ ಇತಿಹಾಸ',
    'Attendance summary': 'ಹಾಜರಾತಿ ಸಾರಾಂಶ',

    /* Leave */
    'Leave balance': 'ರಜೆ ಬಾಕಿ',
    'Leave request': 'ರಜೆ ವಿನಂತಿ',
    'Apply for leave': 'ರಜೆಗೆ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ',
    'Leave type': 'ರಜೆ ಪ್ರಕಾರ',
    'Leave reason': 'ರಜೆಯ ಕಾರಣ',
    'Leave history': 'ರಜೆ ಇತಿಹಾಸ',
    'Casual Leave': 'ಸಾಂದರ್ಭಿಕ ರಜೆ',
    'Sick Leave': 'ಅನಾರೋಗ್ಯ ರಜೆ',
    'Earned Leave': 'ಗಳಿಸಿದ ರಜೆ',
    'Annual Leave': 'ವಾರ್ಷಿಕ ರಜೆ',
    'Maternity Leave': 'ಮಾತೃತ್ವ ರಜೆ',
    'Paternity Leave': 'ಪಿತೃತ್ವ ರಜೆ',
    'Approve': 'ಅನುಮೋದಿಸಿ',
    'Reject': 'ತಿರಸ್ಕರಿಸಿ',

    /* Tasks and projects */
    'My work': 'ನನ್ನ ಕೆಲಸ',
    'Task details': 'ಕಾರ್ಯದ ವಿವರಗಳು',
    'New task': 'ಹೊಸ ಕಾರ್ಯ',
    'Create task': 'ಕಾರ್ಯ ರಚಿಸಿ',
    'Edit task': 'ಕಾರ್ಯ ತಿದ್ದುಪಡಿ ಮಾಡಿ',
    'Task title': 'ಕಾರ್ಯದ ಶೀರ್ಷಿಕೆ',
    'Task description': 'ಕಾರ್ಯದ ವಿವರಣೆ',
    'Task status': 'ಕಾರ್ಯದ ಸ್ಥಿತಿ',
    'Assigned tasks': 'ನಿಯೋಜಿಸಿದ ಕಾರ್ಯಗಳು',
    'Unassigned': 'ನಿಯೋಜಿಸಿಲ್ಲ',
    'To Do': 'ಮಾಡಬೇಕಾದದ್ದು',
    'Review': 'ಪರಿಶೀಲನೆ',
    'Done': 'ಮುಗಿದಿದೆ',
    'Kanban': 'ಕಾನ್ಬನ್',
    'Gantt': 'ಗ್ಯಾಂಟ್',
    'Milestones': 'ಮೈಲಿಗಲ್ಲುಗಳು',
    'Project overview': 'ಯೋಜನೆಯ ಅವಲೋಕನ',
    'Project details': 'ಯೋಜನೆಯ ವಿವರಗಳು',
    'Project name': 'ಯೋಜನೆಯ ಹೆಸರು',
    'Project manager': 'ಯೋಜನಾ ವ್ಯವಸ್ಥಾಪಕ',
    'Budget': 'ಬಜೆಟ್',
    'Deadline': 'ಗಡುವು',

    /* Payroll */
    'Payroll overview': 'ವೇತನದ ಅವಲೋಕನ',
    'Salary': 'ಸಂಬಳ',
    'Basic salary': 'ಮೂಲ ಸಂಬಳ',
    'Net salary': 'ನಿವ್ವಳ ಸಂಬಳ',
    'Gross salary': 'ಒಟ್ಟು ಸಂಬಳ',
    'Deductions': 'ಕಡಿತಗಳು',
    'Allowances': 'ಭತ್ಯೆಗಳು',
    'Bonus': 'ಬೋನಸ್',
    'Payslip': 'ವೇತನ ಚೀಟಿ',
    'Generate payslip': 'ವೇತನ ಚೀಟಿ ರಚಿಸಿ',
    'Payment date': 'ಪಾವತಿ ದಿನಾಂಕ',
    'Payment status': 'ಪಾವತಿ ಸ್ಥಿತಿ',

    /* HR and employees */
    'Employee details': 'ಉದ್ಯೋಗಿಯ ವಿವರಗಳು',
    'Employee ID': 'ಉದ್ಯೋಗಿ ಐಡಿ',
    'Joining date': 'ಸೇರ್ಪಡೆ ದಿನಾಂಕ',
    'Employment type': 'ಉದ್ಯೋಗದ ಪ್ರಕಾರ',
    'Full time': 'ಪೂರ್ಣ ಸಮಯ',
    'Part time': 'ಅರೆಕಾಲಿಕ',
    'Contract': 'ಒಪ್ಪಂದ',
    'Probation': 'ಪರೀಕ್ಷಾ ಅವಧಿ',
    'Notice period': 'ನೋಟಿಸ್ ಅವಧಿ',
    'Personal information': 'ವೈಯಕ್ತಿಕ ಮಾಹಿತಿ',
    'Work information': 'ಕೆಲಸದ ಮಾಹಿತಿ',
    'Emergency contact': 'ತುರ್ತು ಸಂಪರ್ಕ',
    'Onboarding checklist': 'ಆನ್‌ಬೋರ್ಡಿಂಗ್ ಪರಿಶೀಲನಾ ಪಟ್ಟಿ',

    /* Communication */
    'New message': 'ಹೊಸ ಸಂದೇಶ',
    'Send message': 'ಸಂದೇಶ ಕಳುಹಿಸಿ',
    'Type a message...': 'ಸಂದೇಶವನ್ನು ಟೈಪ್ ಮಾಡಿ...',
    'No messages yet': 'ಇನ್ನೂ ಯಾವುದೇ ಸಂದೇಶಗಳಿಲ್ಲ',
    'Online': 'ಆನ್‌ಲೈನ್',
    'Offline': 'ಆಫ್‌ಲೈನ್',
    'New announcement': 'ಹೊಸ ಪ್ರಕಟಣೆ',
    'Send': 'ಕಳುಹಿಸಿ',

    /* Settings */
    'General settings': 'ಸಾಮಾನ್ಯ ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    'Account settings': 'ಖಾತೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    'Profile settings': 'ಪ್ರೊಫೈಲ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    'Security': 'ಭದ್ರತೆ',
    'Privacy': 'ಗೌಪ್ಯತೆ',
    'Choose language': 'ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
    'English': 'ಇಂಗ್ಲಿಷ್',
    'Hindi': 'ಹಿಂದಿ',
    'Kannada': 'ಕನ್ನಡ',
    'Email notifications': 'ಇಮೇಲ್ ಅಧಿಸೂಚನೆಗಳು',
    'Save preferences': 'ಆದ್ಯತೆಗಳನ್ನು ಉಳಿಸಿ',

    /* Authentication */
    'Password': 'ಪಾಸ್‌ವರ್ಡ್',
    'Current password': 'ಪ್ರಸ್ತುತ ಪಾಸ್‌ವರ್ಡ್',
    'New password': 'ಹೊಸ ಪಾಸ್‌ವರ್ಡ್',
    'Confirm password': 'ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ',
    'Forgot password?': 'ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?',
    'Reset password': 'ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ',
    'Change password': 'ಪಾಸ್‌ವರ್ಡ್ ಬದಲಾಯಿಸಿ',
    'Remember me': 'ನನ್ನನ್ನು ನೆನಪಿಡಿ',

    /* Support and AI */
    'Help': 'ಸಹಾಯ',
    'Help center': 'ಸಹಾಯ ಕೇಂದ್ರ',
    'New ticket': 'ಹೊಸ ಟಿಕೆಟ್',
    'My tickets': 'ನನ್ನ ಟಿಕೆಟ್‌ಗಳು',
    'Ticket details': 'ಟಿಕೆಟ್ ವಿವರಗಳು',
    'Ask anything': 'ಏನನ್ನಾದರೂ ಕೇಳಿ',
    'Generate': 'ರಚಿಸಿ',
    'Copy': 'ನಕಲಿಸಿ',
    'Copied': 'ನಕಲಿಸಲಾಗಿದೆ',

    /* Miscellaneous */
    'Install app': 'ಆ್ಯಪ್ ಸ್ಥಾಪಿಸಿ',
    'Leaderboard': 'ಲೀಡರ್‌ಬೋರ್ಡ್'
  }
};

/* =========================================================
   TRANSLATION ENGINE
========================================================= */

// Your dictionary (D) wins over the additional one (EXTRA). Lookups also work for different case ("pending" -> "Pending"),
// "..." vs "…" and a trailing colon, so status words and labels coming from the server are covered too.
const DICT = { hi: { ...EXTRA.hi, ...D.hi }, kn: { ...EXTRA.kn, ...D.kn } };
const LOWER = {};
const lookup = (lang, raw) => {
  const dict = DICT[lang];
  if (!dict || !raw) return undefined;
  if (dict[raw] !== undefined) return dict[raw];
  const idx = LOWER[lang] || (LOWER[lang] = Object.fromEntries(Object.entries(dict).map(([k, v]) => [k.toLowerCase(), v])));
  const tries = [raw.toLowerCase()];
  if (raw.endsWith('...')) tries.push(raw.slice(0, -3).toLowerCase() + '…');
  if (raw.endsWith('…')) tries.push(raw.slice(0, -1).toLowerCase() + '...');
  for (const k of tries) if (idx[k] !== undefined) return idx[k];
  if (raw.endsWith(':')) { const base = lookup(lang, raw.slice(0, -1)); if (base !== undefined) return base + ':'; }
  return patterns(lang, raw);
};

// Texts that contain a value ("Due Dec 19, 2026", "Held by Priya"). {1} is the captured value, itself translated/localised.
const PATTERNS = [
  { re: /^Due (.+)$/, hi: 'अंतिम तिथि {1}', kn: 'ಕೊನೆಯ ದಿನಾಂಕ {1}' },
  { re: /^Overdue · (.+)$/, hi: 'विलंबित · {1}', kn: 'ತಡವಾಗಿದೆ · {1}' },
  { re: /^From (.+)$/, hi: '{1} की ओर से', kn: '{1} ಅವರಿಂದ' },
  { re: /^Held by (.+)$/, hi: '{1} के पास', kn: '{1} ಬಳಿ' },
  { re: /^Welcome, (.+)$/, hi: 'स्वागत है, {1}', kn: 'ಸ್ವಾಗತ, {1}' },
  { re: /^Submitted (.+)$/, hi: 'जमा किया {1}', kn: 'ಸಲ್ಲಿಸಲಾಗಿದೆ {1}' },
  { re: /^Issued (.+)$/, hi: 'जारी {1}', kn: 'ವಿತರಿಸಲಾಗಿದೆ {1}' },
  { re: /^(\d+) records?$/, hi: '{1} रिकॉर्ड', kn: '{1} ದಾಖಲೆಗಳು' },
  { re: /^(\d+) \/ (\d+) completed$/, hi: '{1} / {2} पूर्ण', kn: '{1} / {2} ಪೂರ್ಣಗೊಂಡಿದೆ' },
];
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const LOCALES = { hi: 'hi-IN', kn: 'kn-IN' };
const patterns = (lang, raw) => {
  const dm = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(raw);          // "Dec 19, 2026" -> localised date
  if (dm && MONTHS[dm[1]] !== undefined && LOCALES[lang]) {
    return new Intl.DateTimeFormat(LOCALES[lang], { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(+dm[3], MONTHS[dm[1]], +dm[2]));
  }
  for (const p of PATTERNS) {
    const m = p.re.exec(raw);
    if (m) return p[lang].replace(/\{(\d)\}/g, (_, i) => lookup(lang, m[+i]) ?? m[+i]);
  }
  return undefined;
};

const interpolate = (value, params) => {
  if (!params || typeof value !== 'string') return value;

  return value.replace(/\{(\w+)\}/g, (match, key) => {
    return params[key] !== undefined ? String(params[key]) : match;
  });
};

const translate = (lang, value, params) => {
  if (typeof value !== 'string') return value;

  const translated = lookup(lang, value) ?? value;
  return interpolate(translated, params);
};

/* =========================================================
   AUTOMATIC PAGE TRANSLATION
   Translates every visible label, button, heading, table header, placeholder and tooltip on every page that exactly matches
   a dictionary entry, so the whole website follows the selected language without editing each page. English restores the
   original text. Text typed by users (inputs, textareas, anything inside [data-no-translate]) is never touched.
========================================================= */

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'KBD', 'NOSCRIPT', 'SVG', 'TITLE']);
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function skipped(el) {
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    if (SKIP_TAGS.has(n.tagName.toUpperCase()) || n.hasAttribute('data-no-translate') || n.isContentEditable) return true;
  }
  return false;
}

function startAutoTranslate(getLang) {
  if (!isBrowser) return { stop: () => {}, rescan: () => {} };
  const texts = new WeakMap();   // Text node  -> { orig, shown }
  const attrs = new WeakMap();   // Element    -> { attr: { orig, shown } }
  const pending = new Set();
  let raf = 0;

  const doText = (node) => {
    const lang = getLang();
    const rec = texts.get(node);
    const cur = node.nodeValue;
    const base = rec && cur === rec.shown ? rec.orig : cur;     // if React rewrote the node, treat the new value as the original
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(base);
    const tr = lang === 'en' || !m[2] ? undefined : lookup(lang, m[2]);
    if (tr === undefined) {
      if (rec && cur === rec.shown) node.nodeValue = rec.orig;
      texts.delete(node);
      return;
    }
    const shown = m[1] + tr + m[3];
    if (cur !== shown) node.nodeValue = shown;
    texts.set(node, { orig: base, shown });
  };

  const doAttrs = (el) => {
    const lang = getLang();
    const recs = attrs.get(el) || {};
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) { delete recs[a]; continue; }
      const cur = el.getAttribute(a);
      const rec = recs[a];
      const base = rec && cur === rec.shown ? rec.orig : cur;
      const tr = lang === 'en' ? undefined : lookup(lang, base.trim());
      if (tr === undefined) {
        if (rec && cur === rec.shown) el.setAttribute(a, rec.orig);
        delete recs[a];
        continue;
      }
      if (cur !== tr) el.setAttribute(a, tr);
      recs[a] = { orig: base, shown: tr };
    }
    attrs.set(el, recs);
  };

  const scan = (root) => {
    if (!root) return;
    if (root.nodeType === 3) { if (!skipped(root.parentElement)) doText(root); return; }
    if (root.nodeType !== 1 || skipped(root)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!skipped(n.parentElement)) doText(n);
    const els = root.querySelectorAll('[placeholder],[title],[aria-label],[alt]');
    els.forEach((el) => { if (!skipped(el)) doAttrs(el); });
    if (root.matches?.('[placeholder],[title],[aria-label],[alt]')) doAttrs(root);
  };

  const flush = () => {
    raf = 0;
    const items = [...pending]; pending.clear();
    items.forEach((n) => { if (n.isConnected) scan(n); });
  };
  const queue = (n) => { pending.add(n); if (!raf) raf = requestAnimationFrame(flush); };

  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach((n) => queue(n));
      else if (r.type === 'characterData') { const rec = texts.get(r.target); if (!rec || r.target.nodeValue !== rec.shown) queue(r.target); }
      else if (r.type === 'attributes') queue(r.target);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  scan(document.body);
  return { rescan: () => scan(document.body), stop: () => { observer.disconnect(); if (raf) cancelAnimationFrame(raf); } };
}

/* =========================================================
   CONTEXT
========================================================= */

const Ctx = createContext({
  lang: 'en',
  setLang: () => {},
  t: (s) => s,
  langs: LANGS,
  isEnglish: true
});

export const useT = () => useContext(Ctx);

/* =========================================================
   LANGUAGE PROVIDER
========================================================= */

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(getSavedLanguage);

  const setLang = useCallback((nextLang) => {
    const valid = LANGS.some((l) => l.code === nextLang);
    if (!valid) return;

    setLangState(nextLang);

    if (isBrowser) {
      try {
        localStorage.setItem(STORAGE_KEY, nextLang);
      } catch {
        // Continue even if browser storage is unavailable.
      }

      document.documentElement.lang = nextLang;
    }
  }, []);

  const t = useCallback((value, params) => {
    return translate(lang, value, params);
  }, [lang]);

  useEffect(() => {
    if (!isBrowser) return;

    document.documentElement.lang = lang;

    const handleStorage = (event) => {
      if (event.key !== STORAGE_KEY) return;

      const next = LANGS.some((l) => l.code === event.newValue)
        ? event.newValue
        : 'en';

      setLangState(next);
    };

    window.addEventListener('storage', handleStorage);

    return () => window.removeEventListener('storage', handleStorage);
  }, [lang]);

  const langRef = useRef(lang);
  langRef.current = lang;
  const auto = useRef(null);
  useEffect(() => { auto.current = startAutoTranslate(() => langRef.current); return () => auto.current?.stop(); }, []);
  useEffect(() => { auto.current?.rescan(); }, [lang]);

  const value = useMemo(() => ({
    lang,
    setLang,
    t,
    langs: LANGS,
    isEnglish: lang === 'en'
  }), [lang, setLang, t]);

  return (
    <Ctx.Provider value={value}>
      {children}
    </Ctx.Provider>
  );
}

/* =========================================================
   LANGUAGE SWITCHER
========================================================= */

export function LangSwitch({ onChange, className = '' }) {
  const { lang, setLang } = useT();

  const change = (event) => {
    const next = event.target.value;
    setLang(next);
    onChange?.(next);
  };

  return (
    <select
      aria-label="Language"
      title="Choose language"
      className={`input !w-auto !py-2 text-sm font-medium ${className}`}
      value={lang}
      onChange={change}
    >
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>
          {l.native}
        </option>
      ))}
    </select>
  );
}

/* =========================================================
   OPTIONAL LANGUAGE HELPERS
========================================================= */

export function useFormat() {
  const { lang } = useT();

  const locale = lang === 'hi'
    ? 'hi-IN'
    : lang === 'kn'
      ? 'kn-IN'
      : 'en-IN';

  const date = useCallback((value, options = {}) => {
    if (!value) return '—';

    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      ...options
    }).format(new Date(value));
  }, [locale]);

  const number = useCallback((value, options = {}) => {
    return new Intl.NumberFormat(locale, options).format(
      Number(value || 0)
    );
  }, [locale]);

  const currency = useCallback((value, currencyCode = 'INR') => {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
      maximumFractionDigits: 2
    }).format(Number(value || 0));
  }, [locale]);

  return { locale, date, number, currency };
}
