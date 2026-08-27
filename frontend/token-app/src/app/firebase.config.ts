import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBJ7P1oTTYSIIMbmtYNa_Kp82e8tFUck1U',
  authDomain: 'chat-ia-a527f.firebaseapp.com',
  projectId: 'chat-ia-a527f',
  storageBucket: 'chat-ia-a527f.firebasestorage.app',
  messagingSenderId: '896609129280',
  appId: '1:896609129280:web:645913a02d713b328ca0a5',
  measurementId: 'G-NYTHERJYTM',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
