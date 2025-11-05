'use server';

import { getWatchlistSymbolsByEmail } from '@/lib/actions/watchlist.actions';
import { getNews } from '@/lib/actions/finnhub.actions';

export async function getWatchlistSummaryByEmail(email: string): Promise<{ summary: string; symbols: string[] }> {
  const symbols = await getWatchlistSymbolsByEmail(email);
  const unique = Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)));

  if (unique.length === 0) {
    return { summary: 'No symbols found in your watchlist yet.', symbols: [] };
  }

  let articles: MarketNewsArticle[] = [];
  try {
    articles = await getNews(unique);
  } catch (e) {
    console.error('Failed to fetch news for watchlist summary', e);
  }

  try {
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return { summary: 'Gemini API key not configured. Unable to generate summary.', symbols: unique };
    }

    const prompt = `📊 **WATCHLIST SUMMARY** for ${unique.join(', ')}

📰 Recent News: ${JSON.stringify(articles ?? [])}

**TASK:** Create 3-4 bullet points highlighting ONLY the most important developments.

**FORMAT:**
• **SYMBOL** - Key development (1 sentence)
• **SYMBOL** - Key development (1 sentence)

**RULES:**
- Use simple language
- Focus on price impact
- Skip minor news
- Bold symbols for emphasis`;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No recent highlights available.';
    return { summary: text, symbols: unique };
  } catch (e) {
    console.error('Gemini summary error:', e);
    return { summary: 'Unable to generate summary at this time.', symbols: unique };
  }
}


