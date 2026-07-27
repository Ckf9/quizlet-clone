# Quizlet Clone 🧠✨

A full-featured Quizlet Clone built with React, Vite, TailwindCSS, Framer Motion, and Google Gemini AI.

## 🚀 Features

- **Smart Q&A Mode:** AI-powered answer grading using Google Gemini (`gemini-3.5-flash`) with local fallback grading and manual answer override ("I was right").
- **Anki Spaced Repetition Mode:** Interactive 3D flashcards implementing the SM-2 algorithm with point-by-point bullet reveals and keyboard shortcuts (Space to flip/reveal, 1-4 for ratings).
- **AI Document-to-Deck Generator:** Paste raw notes, syllabi, or documents and let Gemini automatically extract terms, definitions, and bulleted lists.
- **Interactive Match Game:** Fast-paced matching game with dynamic layout, click mechanics, and penalty calculations.
- **Learn & Test Modes:** Comprehensive study modes to test retention.
- **Audio & Visual FX:** Micro-animations (Framer Motion) and audio feedback.

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, React Router DOM
- **Styling:** Tailwind CSS, Framer Motion, Canvas Confetti
- **AI Integration:** Google Gemini API (`gemini-3.5-flash`)
- **Backend / Storage (Optional):** Supabase

## 🏁 Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or pnpm

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/Ckf9/quizlet-clone.git
   cd quizlet-clone
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure Environment Variables:
   Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```

   Inside `.env`:
   ```env
   VITE_GEMINI_API_KEY=your_gemini_api_key_here
   VITE_SUPABASE_URL=your_supabase_url
   VITE_SUPABASE_ANON_KEY=your_supabase_key
   ```

4. Start Development Server:
   ```bash
   npm run dev
   ```

5. Build for Production:
   ```bash
   npm run build
   ```

## 📁 Project Structure

```
quizlet-clone/
├── src/
│   ├── components/
│   │   ├── AnkiMode/         # Anki SM-2 flashcard mode with 3D flips
│   │   ├── SmartQAMode/      # AI written-answer grading
│   │   ├── DeckGenerator/   # AI auto-generation from text documents
│   │   ├── Flashcard/       # 3D Card components with point-by-point reveal
│   │   ├── MatchGame/       # Matching game mode
│   │   ├── LearnMode/       # Progressive learning mode
│   │   └── TestMode/        # Multiple choice & written tests
│   ├── context/
│   │   └── AppContext.jsx   # State management & SM-2 algorithm persistence
│   ├── utils/
│   │   ├── geminiGrader.js  # Gemini 3.5 Flash integration & AI generation
│   │   ├── parser.js        # Multiformat text parser (TSV, CSV, bullets, lists)
│   │   └── leitner.js       # Mastery calculation utilities
│   ├── App.jsx              # Main router setup
│   └── main.jsx             # React entry point
├── .env.example
├── index.html
├── package.json
└── vite.config.js
```

## 🤖 Working with Jules / AI Agents

This repository is optimized for AI agent collaboration (Jules, Cursor, Gemini Antigravity):
- Run `npm run build` to verify syntax and bundling integrity.
- `src/utils/geminiGrader.js` handles AI grading and document-to-deck parsing using `gemini-3.5-flash`.
- `src/context/AppContext.jsx` maintains card state and SM-2 algorithm data.
