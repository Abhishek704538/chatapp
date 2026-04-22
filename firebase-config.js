import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";
import { getMessaging } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging.js";

// TODO: Replace with your actual Firebase config from the console
const firebaseConfig = {
  apiKey: "AIzaSyAW4TPNvWmm9fn_AwbRsNwQSM0tDmz8910",
  authDomain: "chatapp-e64b3.firebaseapp.com",
  projectId: "chatapp-e64b3",
  storageBucket: "chatapp-e64b3.firebasestorage.app",
  messagingSenderId: "365713978062",
  appId: "1:365713978062:web:9b7562829aa0bc915bd69f",
  measurementId: "G-6H067M4RRV"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const messaging = getMessaging(app);
