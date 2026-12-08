import type { Lang } from '../types';

export const COPY: Record<Lang, {
  brandSubtitle: string;
  tabUpload: string;
  tabManage: string;
  connectDrive: string;
  driveConnected: string;
  heroTitle: string;
  heroDesc: string;
  dropTitle: string;
  dropSub: string;
  pickFiles: string;
  takePhoto: string;
  step1Badge: string;
  step2Badge: string;
  step3Badge: string;
  stagedTitle: string;
  clearAll: string;
  addMore: string;
  cropBtn: string;
  cropPdfBtn: string;
  resetBtn: string;
  croppedBadge: string;
  saveWhereTitle: string;
  styleClientFirst: string;
  styleWorkFirst: string;
  styleSingle: string;
  styleExisting: string;
  clientLabel: string;
  clientPlaceholder: string;
  workLabel: string;
  workPlaceholder: string;
  folderLabel: string;
  folderPlaceholder: string;
  existingFolderSelected: string;
  changeFolder: string;
  pathPreviewLabel: string;
  mergePdfLabel: string;
  saveAllBtn: string;
  savingBtn: string;
  downloadLocalBtn: string;
  setupNeededHint: string;
  setupNow: string;
  successTitle: string;
  successDesc: string;
  openDriveFolder: string;
  uploadMoreBtn: string;
  emptyHint: string;
  cropModalTitle: string;
  applyCrop: string;
  cancel: string;
  rotate90: string;
  enhanceDoc: string;
  aspectFree: string;
  aspectA4: string;
  aspectCard: string;
  aspectSquare: string;
  pageLabel: string;
  pdfCropNote: string;
}> = {
  en: {
    brandSubtitle: 'Upload, Crop & Manage Client/Work Docs in Google Drive',
    tabUpload: 'Upload & Crop',
    tabManage: 'Manage Drive Folders',
    connectDrive: 'Connect Google Drive',
    driveConnected: 'Drive Connected',
    heroTitle: 'Upload Everything First. Crop Later. Auto-Organize in Drive.',
    heroDesc: 'Drop photos, PDFs, or documents together. Crop right here, pick Client & Work Type, and save straight into organized Google Drive folders.',
    dropTitle: 'Drop files, PDFs & photos here',
    dropSub: 'Supports PDF, JPG, PNG, Word, Excel, ZIP — select multiple files at once',
    pickFiles: 'Select All Files / PDFs',
    takePhoto: 'Scan / Camera',
    step1Badge: '1. Upload All',
    step2Badge: '2. Crop Any File',
    step3Badge: '3. Auto-Folder in Drive',
    stagedTitle: 'Ready to Crop & Save',
    clearAll: 'Clear All',
    addMore: 'Add More Files',
    cropBtn: 'Crop',
    cropPdfBtn: 'Crop Page',
    resetBtn: 'Reset',
    croppedBadge: 'Cropped',
    saveWhereTitle: 'Where to Save in Google Drive?',
    styleClientFirst: 'Client → Work',
    styleWorkFirst: 'Work → Client',
    styleSingle: 'Single Folder',
    styleExisting: 'Existing Folder',
    clientLabel: 'Client Name',
    clientPlaceholder: 'e.g. Rahul Sharma',
    workLabel: 'Work / Service Type',
    workPlaceholder: 'e.g. GST Filing, Solar, KYC',
    folderLabel: 'Folder Name',
    folderPlaceholder: 'e.g. Client Docs - Dec 2026',
    existingFolderSelected: 'Saving directly inside selected Drive folder:',
    changeFolder: 'Browse / Change',
    pathPreviewLabel: 'Folder Path in Drive:',
    mergePdfLabel: 'Merge all images into 1 PDF before saving',
    saveAllBtn: 'Save All to Google Drive',
    savingBtn: 'Saving to Google Drive...',
    downloadLocalBtn: 'Download Cropped',
    setupNeededHint: 'Connect your Google Drive once to save directly.',
    setupNow: 'Setup Drive Now',
    successTitle: 'All files saved to Google Drive!',
    successDesc: 'Your documents and cropped scans are neatly organized.',
    openDriveFolder: 'Open Folder in Google Drive',
    uploadMoreBtn: 'Start Another Batch',
    emptyHint: 'Upload multiple documents or PDFs together — crop any of them right here before saving.',
    cropModalTitle: 'Crop & Enhance Document',
    applyCrop: 'Apply Crop',
    cancel: 'Cancel',
    rotate90: 'Rotate 90°',
    enhanceDoc: 'Doc Scan Clarity',
    aspectFree: 'Free',
    aspectA4: 'A4 Page',
    aspectCard: 'ID Card',
    aspectSquare: '1:1',
    pageLabel: 'Page',
    pdfCropNote: 'Saves cropped selection as a crisp PNG image.',
  },
  hi: {
    brandSubtitle: 'अपलोड, क्रॉप और Client/Work फ़ोल्डर यहीं से मैनेज करें',
    tabUpload: 'अपलोड और क्रॉप',
    tabManage: 'Drive फ़ोल्डर मैनेज करें',
    connectDrive: 'Google Drive जोड़ें',
    driveConnected: 'Drive जुड़ा हुआ है',
    heroTitle: 'पहले सब अपलोड करें। यहीं क्रॉप करें। 1 क्लिक में सही फ़ोल्डर में सेव।',
    heroDesc: 'फ़ोटो, PDF या कोई भी डॉक्यूमेंट एक साथ डालें। यहीं क्रॉप करें, Client और काम चुनें — फ़ोल्डर अपनेआप बन जाएगा।',
    dropTitle: 'यहाँ फ़ाइलें, PDF और फ़ोटो डालें',
    dropSub: 'PDF, JPG, PNG, Word, Excel — एक साथ जितनी चाहें फ़ाइलें चुनें',
    pickFiles: 'फ़ाइलें / PDF चुनें',
    takePhoto: 'कैमरा से स्कैन करें',
    step1Badge: '1. सब अपलोड करें',
    step2Badge: '2. यहीं क्रॉप करें',
    step3Badge: '3. Client / Work सेव',
    stagedTitle: 'अपलोड की गई फ़ाइलें',
    clearAll: 'सब हटाएँ',
    addMore: 'और फ़ाइलें जोड़ें',
    cropBtn: 'क्रॉप करें',
    cropPdfBtn: 'पेज क्रॉप करें',
    resetBtn: 'रीसेट',
    croppedBadge: 'क्रॉप हो गया',
    saveWhereTitle: 'Google Drive में कहाँ और कैसे सेव करें?',
    styleClientFirst: 'Client → काम',
    styleWorkFirst: 'काम → Client',
    styleSingle: 'एक फ़ोल्डर',
    styleExisting: 'पुराना फ़ोल्डर',
    clientLabel: 'क्लाइंट का नाम (Client)',
    clientPlaceholder: 'जैसे: Rahul Sharma',
    workLabel: 'काम / सर्विस (Work)',
    workPlaceholder: 'जैसे: GST Filing, Solar, KYC',
    folderLabel: 'फ़ोल्डर का नाम',
    folderPlaceholder: 'जैसे: Client Docs - Dec 2026',
    existingFolderSelected: 'चुने हुए Drive फ़ोल्डर में सेव होगा:',
    changeFolder: 'फ़ोल्डर बदलें',
    pathPreviewLabel: 'Drive में फ़ोल्डर इस तरह बनेगा:',
    mergePdfLabel: 'सेव करने से पहले सभी फ़ोटो को 1 PDF बनाएँ',
    saveAllBtn: 'Google Drive में सेव करें',
    savingBtn: 'Google Drive में सेव हो रहा है...',
    downloadLocalBtn: 'क्रॉप डाउनलोड करें',
    setupNeededHint: 'सीधे Drive में सेव करने के लिए 1 बार Google Drive कनेक्ट करें।',
    setupNow: 'Drive सेटअप करें',
    successTitle: 'सभी फ़ाइलें Google Drive में सेव हो गईं!',
    successDesc: 'आपके सारे डॉक्यूमेंट और क्रॉप की गई फ़ाइलें सही फ़ोल्डर में सेव हैं।',
    openDriveFolder: 'Google Drive में फ़ोल्डर खोलें',
    uploadMoreBtn: 'नया बैच अपलोड करें',
    emptyHint: 'एक साथ कई डॉक्यूमेंट या PDF डालें — सेव करने से पहले आप यहीं किसी को भी क्रॉप कर सकते हैं।',
    cropModalTitle: 'डॉक्यूमेंट क्रॉप और साफ़ करें',
    applyCrop: 'क्रॉप सेव करें',
    cancel: 'रद्द करें',
    rotate90: '90° घुमाएँ',
    enhanceDoc: 'डॉक्यूमेंट साफ़ करें',
    aspectFree: 'फ़्री',
    aspectA4: 'A4 पेज',
    aspectCard: 'ID कार्ड',
    aspectSquare: '1:1',
    pageLabel: 'पेज',
    pdfCropNote: 'क्रॉप किया गया हिस्सा साफ़ PNG इमेज के रूप में सेव होगा।',
  },
};
