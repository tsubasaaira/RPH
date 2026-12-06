import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// Firebase Web configuration for the separate RPH Smart Praktikum project.
// Firebase web config is public client configuration; protect data with Firestore Rules.
const firebaseConfig = {
  apiKey: 'AIzaSyA7PS-Z4YP8TLqBOsgVGdaqtrSb-XzGKb4',
  authDomain: 'rph-smart-praktikum.firebaseapp.com',
  projectId: 'rph-smart-praktikum',
  storageBucket: 'rph-smart-praktikum.firebasestorage.app',
  messagingSenderId: '687990825799',
  appId: '1:687990825799:web:56b2247fb00276f988a262',
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const firebaseProjectId = firebaseConfig.projectId;
