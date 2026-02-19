Voting System Backend - White Matrix Internship
​Tech Stack
​Runtime: Node.js & Express
​Database: Firebase Firestore
​Auth: Firebase Admin SDK (OAuth verification)
​API Endpoints
​GET /api/candidates: Fetches the list of candidates to be voted for.
​POST /api/vote: Submits a vote. Requires: Authorization: Bearer <ID_TOKEN> header. Prevents duplicate voting using Google UID.
"Testing: Use Postman to send a POST request with a Raw JSON body: {"idToken": "...", "name": "...", "linkedInprofile": "..."}"
​GET /api/voters: Returns a wall of voters including Name and LinkedIn profile link.
​POST /api/forgot-password: Generates a Firebase password reset link for the provided email.