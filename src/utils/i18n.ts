import type { Lang } from '../types';

export const COPY: Record<Lang, {
  brandSubtitle: string;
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
  folderLabel: string;
  folderPlaceholder: string;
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
    brandSubtitle: 'Upload, Crop & Save to Google Drive in 1 Click',
    connectDrive: 'Connect Google Drive',
    driveConnected: 'Drive Connected',
    heroTitle: 'Upload Everything First. Crop Later. Save in 1 Click.',
    heroDesc: 'Drop photos, PDFs, or any documents together. Crop any page or photo right here, then save everything into a brand-new Google Drive folder.',
    dropTitle: 'Drop files, PDFs & photos here',
    dropSub: 'Supports PDF, JPG, PNG, Word, Excel, ZIP — select multiple files at once',
    pickFiles: 'Select All Files / PDFs',
    takePhoto: 'Scan / Camera',
    step1Badge: '1. Upload All',
    step2Badge: '2. Crop Any File',
    step3Badge: '3. Save to New Folder',
    stagedTitle: 'Ready to Crop & Save',
    clearAll: 'Clear All',
    addMore: 'Add More Files',
    cropBtn: 'Crop',
    cropPdfBtn: 'Crop Page',
    resetBtn: 'Reset',
    croppedBadge: 'Cropped',
    folderLabel: 'New Google Drive Folder Name',
    folderPlaceholder: 'e.g. Client KYC Docs - Dec 2026',
    mergePdfLabel: 'Merge all images into 1 PDF before saving',
    saveAllBtn: 'Save All to New Drive Folder',
    savingBtn: 'Saving to Google Drive...',
    downloadLocalBtn: 'Download Cropped',
    setupNeededHint: 'Connect your Google Drive once (takes 1 min) to save directly.',
    setupNow: 'Setup Drive Now',
    successTitle: 'All files saved to your new Google Drive folder!',
    successDesc: 'Your documents and cropped scans are safely stored.',
    openDriveFolder: 'Open Folder in Google Drive',
    uploadMoreBtn: 'Start Another Batch',
    emptyHint: 'Upload multiple documents or PDFs together — you can crop any of them right here before saving.',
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
    brandSubtitle: '1 क्लिक में अपलोड, क्रॉप और Google Drive में सेव करें',
    connectDrive: 'Google Drive जोड़ें',
    driveConnected: 'Drive जुड़ा हुआ है',
    heroTitle: 'पहले सब अपलोड करें। फिर क्रॉप करें। 1 क्लिक में Drive में सेव करें।',
    heroDesc: 'फ़ोटो, PDF या कोई भी डॉक्यूमेंट एक साथ डालें। यहीं पर किसी भी फ़ाइल को क्रॉप करें और नए Google Drive फ़ोल्डर में सेव करें।',
    dropTitle: 'यहाँ फ़ाइलें, PDF और फ़ोटो डालें',
    dropSub: 'PDF, JPG, PNG, Word, Excel — एक साथ जितनी चाहें फ़ाइलें चुनें',
    pickFiles: 'फ़ाइलें / PDF चुनें',
    takePhoto: 'कैमरा से स्कैन करें',
    step1Badge: '1. सब अपलोड करें',
    step2Badge: '2. यहीं क्रॉप करें',
    step3Badge: '3. नए फ़ोल्डर में सेव',
    stagedTitle: 'अपलोड की गई फ़ाइलें',
    clearAll: 'सब हटाएँ',
    addMore: 'और फ़ाइलें जोड़ें',
    cropBtn: 'क्रॉप करें',
    cropPdfBtn: 'पेज क्रॉप करें',
    resetBtn: 'रीसेट',
    croppedBadge: 'क्रॉप हो गया',
    folderLabel: 'नए Google Drive फ़ोल्डर का नाम',
    folderPlaceholder: 'जैसे: Client KYC Docs - Dec 2026',
    mergePdfLabel: 'सेव करने से पहले सभी फ़ोटो को 1 PDF बनाएँ',
    saveAllBtn: 'नए Drive फ़ोल्डर में सेव करें',
    savingBtn: 'Google Drive में सेव हो रहा है...',
    downloadLocalBtn: 'क्रॉप डाउनलोड करें',
    setupNeededHint: 'सीधे Drive में सेव करने के लिए 1 बार Google Drive कनेक्ट करें।',
    setupNow: 'Drive सेटअप करें',
    successTitle: 'सभी फ़ाइलें आपके नए Google Drive फ़ोल्डर में सेव हो गईं!',
    successDesc: 'आपके सारे डॉक्यूमेंट और क्रॉप की गई फ़ाइलें सुरक्षित सेव हैं।',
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
