'use server';

import { fetchBrokerHoldings } from '@/lib/actions/broker.actions';
import { auth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';

export async function getHoldingsPerformanceSummary(userId: string, broker: string) {
  try {
    // Fetch holdings data
    const holdings = await fetchBrokerHoldings(broker as any, userId);
    
    if (!holdings || holdings.length === 0) {
      return { summary: 'No holdings found for performance analysis.', periods: [] };
    }

    // Use Gemini AI to analyze performance
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return { 
        summary: 'Gemini API key not configured. Unable to generate performance analysis.', 
        periods: [],
        holdingsCount: holdings.length 
      };
    }
    
    const performancePrompt = `📈 **PORTFOLIO PERFORMANCE ANALYSIS**

📊 Holdings: ${JSON.stringify(holdings, null, 2)}

**TASK:** Create a concise performance summary with key highlights.

**FORMAT:**
## 📅 **LAST WEEK**
• **TOP GAINER:** SYMBOL (+X%)
• **TOP LOSER:** SYMBOL (-X%)
• **SUMMARY:** 1-line overall performance

## 📅 **LAST MONTH** 
• **TOP GAINER:** SYMBOL (+X%)
• **TOP LOSER:** SYMBOL (-X%)
• **SUMMARY:** 1-line overall performance

## 📅 **6 MONTHS**
• **TOP GAINER:** SYMBOL (+X%)
• **TOP LOSER:** SYMBOL (-X%)
• **SUMMARY:** 1-line overall performance

## 📅 **1 YEAR**
• **TOP GAINER:** SYMBOL (+X%)
• **TOP LOSER:** SYMBOL (-X%)
• **SUMMARY:** 1-line overall performance

**RULES:**
- Keep each section under 3 lines
- Bold symbols and percentages
- Focus on biggest movers only
- Use simple language`;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: performancePrompt }]
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    const summary = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Unable to generate performance analysis.';

    return { 
      summary, 
      periods: ['week', 'month', '6months', 'year'],
      holdingsCount: holdings.length 
    };
  } catch (error) {
    console.error('Performance summary error:', error);
    return { 
      summary: 'Unable to generate performance analysis due to technical issues.', 
      periods: [],
      holdingsCount: 0 
    };
  }
}

export async function getWatchlistTrendsAnalysis(userId: string, watchlistSymbols: string[]) {
  try {
    if (!watchlistSymbols || watchlistSymbols.length === 0) {
      return { summary: 'No watchlist symbols found for trend analysis.', trends: [] };
    }

    // Use Gemini AI to analyze future trends
    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return { 
        summary: 'Gemini API key not configured. Unable to generate trends analysis.', 
        trends: [],
        symbolsCount: watchlistSymbols.length 
      };
    }
    
    const trendsPrompt = `🔮 **FUTURE TRENDS & OPPORTUNITIES**

📊 Watchlist: ${watchlistSymbols.join(', ')}

**TASK:** Create a concise trends analysis with actionable insights.

**FORMAT:**
## ⚡ **SHORT-TERM (1-3 months)**
• **HOT PICKS:** SYMBOL, SYMBOL
• **AVOID:** SYMBOL, SYMBOL
• **KEY CATALYST:** 1-line major event

## 📈 **MEDIUM-TERM (6-12 months)**
• **HOT PICKS:** SYMBOL, SYMBOL
• **AVOID:** SYMBOL, SYMBOL
• **KEY CATALYST:** 1-line major event

## 🚀 **LONG-TERM (1-2 years)**
• **HOT PICKS:** SYMBOL, SYMBOL
• **AVOID:** SYMBOL, SYMBOL
• **KEY CATALYST:** 1-line major event

## ⚠️ **RISKS TO WATCH**
• Risk 1 (1 line)
• Risk 2 (1 line)

**RULES:**
- Max 2 symbols per category
- Bold symbols for emphasis
- Keep each section under 3 lines
- Focus on actionable advice only`;

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${geminiApiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: trendsPrompt }]
          }
        ]
      })
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status}`);
    }

    const data = await response.json();
    const summary = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Unable to generate trends analysis.';

    return { 
      summary, 
      trends: ['short-term', 'medium-term', 'long-term'],
      symbolsCount: watchlistSymbols.length 
    };
  } catch (error) {
    console.error('Trends analysis error:', error);
    return { 
      summary: 'Unable to generate trends analysis due to technical issues.', 
      trends: [],
      symbolsCount: 0 
    };
  }
}
