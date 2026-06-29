// Shared DB context type passed into every route factory
export interface DbContext {
  db: any;    // Firestore-like db handle from mock-firebase
  auth: any;  // Auth handle from mock-firebase
}
