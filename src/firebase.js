// Firebase: sign-in (Google, email, or try-it-out guest) and each student's saved work in Firestore.
// The web config is public by design; the Firestore rules keep every student to their own data.
// No firebase/analytics: the students are minors.
import { initializeApp } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, updateProfile, signInAnonymously, signOut, sendPasswordResetEmail,
} from 'firebase/auth';
import {
  initializeFirestore, persistentLocalCache, doc, getDoc, setDoc, deleteDoc, collection, getDocs, serverTimestamp,
} from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyClY51r0UES41JCrZ713iyr7CxYEFXGYMA',
  authDomain: 'margin-941d7.firebaseapp.com',
  projectId: 'margin-941d7',
  storageBucket: 'margin-941d7.firebasestorage.app',
  messagingSenderId: '704097759655',
  appId: '1:704097759655:web:0603db05825b5eb0758682',
});

export const auth = getAuth(app);
let db;
try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); }
catch { db = initializeFirestore(app, {}); }

export const onUser = cb => onAuthStateChanged(auth, cb);
export const google = () => signInWithPopup(auth, new GoogleAuthProvider());
export const emailIn = (e, p) => signInWithEmailAndPassword(auth, e, p);
export const guest = () => signInAnonymously(auth);
export const logOut = () => signOut(auth);
export const resetPassword = e => sendPasswordResetEmail(auth, e);
export async function emailUp(name, e, p) {
  const c = await createUserWithEmailAndPassword(auth, e, p);
  if (name) await updateProfile(c.user, { displayName: name });
  return c;
}
export const idToken = () => auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve('');

export function authMessage(err) {
  const c = err?.code || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'That email and password do not match an account.';
  if (/email-already-in-use/.test(c)) return 'There is already an account with that email. Log in instead.';
  if (/weak-password/.test(c)) return 'Use at least 6 characters.';
  if (/invalid-email/.test(c)) return 'Enter an email like name@school.in';
  if (/popup-closed|cancelled-popup/.test(c)) return 'The Google window was closed before you finished.';
  if (/popup-blocked/.test(c)) return 'Your browser blocked the Google window. Allow pop-ups for this site and try again.';
  if (/unauthorized-domain/.test(c)) return 'Google sign-in is not switched on for this web address yet.';
  if (/operation-not-allowed|admin-restricted/.test(c)) return 'That way of signing in is not switched on yet.';
  if (/network/.test(c)) return 'No connection. Check your internet and try again.';
  if (/too-many-requests/.test(c)) return 'Too many tries. Wait a minute and try again.';
  return 'Sign-in did not work. Try again.';
}

// ---- Saved work: users/{uid}/... ----
const me = () => auth.currentUser?.uid;
const quiet = p => p.catch(e => { console.warn('[margin] save failed', e?.code || e); return null; });

export const saveProfile = data => me() && quiet(setDoc(doc(db, 'users', me()), { ...data, seenAt: serverTimestamp() }, { merge: true }));
export async function loadProfile() {
  if (!me()) return {};
  const s = await quiet(getDoc(doc(db, 'users', me())));
  return s?.exists() ? s.data() : {};
}

async function list(name) {
  if (!me()) return [];
  const s = await quiet(getDocs(collection(db, 'users', me(), name)));
  return s ? s.docs.map(d => ({ id: d.id, ...d.data() })) : [];
}
const put = (name, id, data) => me() && quiet(setDoc(doc(db, 'users', me(), name, id), data));
const drop = (name, id) => me() && quiet(deleteDoc(doc(db, 'users', me(), name, id)));

export const loadHighlights = () => list('highlights');
export const saveHighlight = (book, lineId) => put('highlights', `${book}_${lineId}`, { book, line: lineId, at: Date.now() });
export const dropHighlight = (book, lineId) => drop('highlights', `${book}_${lineId}`);

export const loadSets = () => list('sets');
export const saveSet = set => put('sets', set.id, JSON.parse(JSON.stringify(set)));

export const loadOwnBooks = () => list('books');
export const saveOwnBook = b => put('books', b.id, b);
export const dropOwnBook = id => drop('books', id);
