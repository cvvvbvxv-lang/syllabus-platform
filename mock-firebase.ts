// mock-firebase.ts
import fs from 'fs';
import path from 'path';

// Simple in-memory database to store documents by collection and id
const DB_FILE = path.join(process.cwd(), 'mock-db.json');

function loadDb(): Record<string, Record<string, any>> {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
    }
  } catch (e) {
    console.error('Failed to load mock-db.json:', e);
  }
  return {
    teachers: {},
    students: {},
    syllabus: {},
    progress: {},
    fees: {}
  };
}

function saveDb(db: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save mock-db.json:', e);
  }
}

// In-memory data store
let store = loadDb();

export function initializeApp(config: any) {
  return { config };
}

export function getFirestore(app: any, databaseId?: string) {
  return { app, databaseId };
}

export function getAuth(app: any) {
  return { app, currentUser: null };
}

export async function signInWithEmailAndPassword(auth: any, email: string, pass: string) {
  return { user: { email } };
}

export async function createUserWithEmailAndPassword(auth: any, email: string, pass: string) {
  return { user: { email } };
}

export function doc(db: any, collectionName: string, id: string) {
  return { type: 'doc', collection: collectionName, id };
}

export function collection(db: any, collectionName: string) {
  return { type: 'collection', collection: collectionName };
}

export function where(field: string, op: string, val: any) {
  return { type: 'where', field, op, val };
}

export function query(collectionRef: any, ...constraints: any[]) {
  return { type: 'query', collection: collectionRef.collection, constraints };
}

export async function getDoc(docRef: any) {
  const collectionData = store[docRef.collection] || {};
  const data = collectionData[docRef.id];
  return {
    exists: () => data !== undefined,
    data: () => data ? JSON.parse(JSON.stringify(data)) : undefined,
    id: docRef.id
  };
}

export async function setDoc(docRef: any, data: any) {
  if (!store[docRef.collection]) {
    store[docRef.collection] = {};
  }
  store[docRef.collection][docRef.id] = JSON.parse(JSON.stringify(data));
  saveDb(store);
}

export async function updateDoc(docRef: any, data: any) {
  if (!store[docRef.collection]) {
    store[docRef.collection] = {};
  }
  const existing = store[docRef.collection][docRef.id] || {};
  store[docRef.collection][docRef.id] = {
    ...existing,
    ...JSON.parse(JSON.stringify(data))
  };
  saveDb(store);
}

export async function deleteDoc(docRef: any) {
  if (store[docRef.collection] && store[docRef.collection][docRef.id]) {
    delete store[docRef.collection][docRef.id];
    saveDb(store);
  }
}

export async function getDocs(ref: any) {
  const collectionName = ref.collection;
  const collectionData = store[collectionName] || {};
  let docs = Object.keys(collectionData).map(id => ({
    id,
    data: collectionData[id]
  }));

  if (ref.type === 'query') {
    for (const constraint of ref.constraints) {
      if (constraint.type === 'where') {
        const { field, op, val } = constraint;
        docs = docs.filter(docItem => {
          const docVal = docItem.data[field];
          if (op === '==') {
            return docVal === val;
          }
          if (op === 'in') {
            return Array.isArray(val) && val.includes(docVal);
          }
          return true;
        });
      }
    }
  }

  const snapshots = docs.map(docItem => ({
    id: docItem.id,
    data: () => JSON.parse(JSON.stringify(docItem.data))
  }));

  return {
    forEach: (callback: (snap: any) => void) => {
      snapshots.forEach(callback);
    },
    docs: snapshots,
    size: snapshots.length,
    empty: snapshots.length === 0
  };
}
