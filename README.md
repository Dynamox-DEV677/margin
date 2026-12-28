# Margin

**Your textbook, with a tutor in the margin.** Built for Ryze Hacks 2026 (AI in Education track), 10–17 Dec 2026.

A Class 9 student opens their textbook in Margin and:

- **Taps any line** to have it explained in plain words, with an everyday example.
- **Asks the tutor anything.** It answers from the book and *points at the exact lines* its answer comes from, turning pages if it needs to.
- **Learns a page step by step.** "Teach me this page" walks through it in short parts, then checks understanding with a question.
- **Solves maths one step at a time.** Try the first move yourself, take a hint, or reveal the working step by step. Typed answers are checked.
- **Has their own working checked.** They write their steps line by line; Margin finds the first step that goes wrong, names the slip and shows the right line when asked.
- **Sees what matters.** The analyzer sums up each page, lists key ideas and words to know, and predicts likely exam questions.
- **Asks for practice in their own words** ("quiz me on this topic", "5 questions on finding solutions", "quiz me on my highlights"). Sets are marked instantly; written answers are marked by the AI with feedback.
- **Brings their own book.** Upload a textbook PDF (pick the chapter or pages) or paste a chapter. Margin reads the words line by line and leaves the pictures and captions out, then every feature works on it.

Highlights, practice sets and your own books are saved to your account (Firebase). Only you can read your data.

## How it works

| Part | What |
|---|---|
| Front end | Vite + plain JavaScript (`src/`). No framework. Black-and-white, line-block design. PDFs are read in the browser with pdf.js (`src/pdf.js`), so the file never leaves the device. |
| Login | Firebase Authentication: Google, email + password, or try as a guest. |
| Saved work | Cloud Firestore, one private tree per student (`firestore.rules`). |
| AI | One Vercel function, `api/ask.js`, relays to Groq (`openai/gpt-oss-120b`, falling back to smaller models when busy). The key never reaches the browser. Every request must carry a valid Firebase ID token, and each student is rate-limited. |
| Accuracy | JSON answers use Groq's strict structured outputs. AI-written maths questions are re-checked in code (`src/check.js`): pair options are substituted into the equation, and questions with zero or several right answers are dropped. |
| Working | `src/working.js` compares each line of a student's working with the line above, using exact fractions. No AI. It covers equations in one and two variables, quadratics, fractions, roots and simple inequalities, and says "Not checked" when it is not sure. Run its tests with `npm test`. Naming a slip by making common mistakes on purpose is an idea from [Proofline](https://github.com/rushtanu14/proofline); the code here is our own. |

The two sample chapters (Science: Mixtures, Maths: Linear Equations in Two Variables) are original text written for Margin, not copied from a textbook.

## Run it

```
npm install
echo GROQ_API_KEY=your_key > .env
npm run dev
```

Open http://localhost:5212. The dev server serves `/api/ask` from `api/ask.js`, the same file Vercel runs.

## Deploy

Vercel, with `GROQ_API_KEY` set as an environment variable. Add the Vercel domain to Firebase Authentication → Settings → Authorized domains, or Google sign-in will fail there.
