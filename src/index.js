/**
 * Feedback Insights Platform - Main Worker
 * Cloudflare Workers application for feedback aggregation and analysis
 * Built by: Product Manager for Cloudflare PM Take-Home Challenge
 */

export default {
  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  }
};

async function handleRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;

  // CORS headers
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  // Handle CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Route handling
    if (path === '/' || path === '/index.html') {
      return serveDashboard(corsHeaders);
    }

    // API Routes
    if (path === '/api/feedback' && request.method === 'POST') {
      return await createFeedback(request, env, corsHeaders);
    }

    if (path === '/api/feedback' && request.method === 'GET') {
      return await getFeedback(request, env, corsHeaders);
    }

    if (path === '/api/analytics' && request.method === 'GET') {
      return await getAnalytics(request, env, corsHeaders);
    }

    if (path === '/api/seed' && request.method === 'POST') {
      return await seedMockData(request, env, corsHeaders);
    }

    if (path === '/api/themes' && request.method === 'GET') {
      return await getThemes(request, env, corsHeaders);
    }

    return new Response('Not Found', { 
      status: 404, 
      headers: corsHeaders 
    });

  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({ 
      error: error.message 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
}

/**
 * Create new feedback entry with AI analysis
 */
async function createFeedback(request, env, corsHeaders) {
  const data = await request.json();
  
  // Validate input
  if (!data.source || !data.title || !data.content) {
    return new Response(JSON.stringify({
      error: 'Missing required fields: source, title, content'
    }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  // Analyse sentiment using Workers AI
  const sentiment = await analyseSentiment(data.content, env);
  
  // Calculate urgency score
  const urgency = calculateUrgency(data.content, data.title);
  
  // Extract themes using AI
  const themes = await extractThemes(data.content, env);

  // Insert into D1
  const result = await env.DB.prepare(`
    INSERT INTO feedback (source, title, content, author, sentiment, sentiment_score, urgency, urgency_score, themes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    data.source,
    data.title,
    data.content,
    data.author || 'Anonymous',
    sentiment.label,
    sentiment.score,
    urgency.label,
    urgency.score,
    JSON.stringify(themes)
  ).run();

  return new Response(JSON.stringify({
    success: true,
    id: result.meta.last_row_id,
    sentiment: sentiment,
    urgency: urgency,
    themes: themes
  }), {
    status: 201,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

/**
 * Get feedback with optional filtering
 */
async function getFeedback(request, env, corsHeaders) {
  const url = new URL(request.url);
  const source = url.searchParams.get('source');
  const sentiment = url.searchParams.get('sentiment');
  const urgency = url.searchParams.get('urgency');
  const limit = parseInt(url.searchParams.get('limit') || '100');
  const offset = parseInt(url.searchParams.get('offset') || '0');

  let query = 'SELECT * FROM feedback WHERE 1=1';
  const params = [];

  if (source) {
    query += ' AND source = ?';
    params.push(source);
  }

  if (sentiment) {
    query += ' AND sentiment = ?';
    params.push(sentiment);
  }

  if (urgency) {
    query += ' AND urgency = ?';
    params.push(urgency);
  }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const result = await env.DB.prepare(query).bind(...params).all();

  // Parse JSON fields
  const feedback = result.results.map(item => ({
    ...item,
    themes: JSON.parse(item.themes || '[]')
  }));

  return new Response(JSON.stringify({
    feedback: feedback,
    total: feedback.length,
    limit: limit,
    offset: offset
  }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

/**
 * Get analytics and aggregated insights
 */
async function getAnalytics(request, env, corsHeaders) {
  // Check KV cache first
  const cacheKey = 'analytics:summary';
  const cached = await env.CACHE.get(cacheKey, 'json');
  
  if (cached) {
    return new Response(JSON.stringify(cached), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  // Calculate analytics from D1
  const [sentimentStats, urgencyStats, sourceStats, totalCount, recentFeedback] = await Promise.all([
    env.DB.prepare('SELECT sentiment, COUNT(*) as count FROM feedback GROUP BY sentiment').all(),
    env.DB.prepare('SELECT urgency, COUNT(*) as count FROM feedback GROUP BY urgency').all(),
    env.DB.prepare('SELECT source, COUNT(*) as count FROM feedback GROUP BY source').all(),
    env.DB.prepare('SELECT COUNT(*) as total FROM feedback').first(),
    env.DB.prepare('SELECT * FROM feedback ORDER BY created_at DESC LIMIT 10').all()
  ]);

  const analytics = {
    total: totalCount.total,
    sentiment: {
      positive: sentimentStats.results.find(s => s.sentiment === 'positive')?.count || 0,
      neutral: sentimentStats.results.find(s => s.sentiment === 'neutral')?.count || 0,
      negative: sentimentStats.results.find(s => s.sentiment === 'negative')?.count || 0
    },
    urgency: {
      p0: urgencyStats.results.find(u => u.urgency === 'p0')?.count || 0,
      p1: urgencyStats.results.find(u => u.urgency === 'p1')?.count || 0,
      p2: urgencyStats.results.find(u => u.urgency === 'p2')?.count || 0,
      p3: urgencyStats.results.find(u => u.urgency === 'p3')?.count || 0
    },
    sources: sourceStats.results.reduce((acc, item) => {
      acc[item.source] = item.count;
      return acc;
    }, {}),
    recentFeedback: recentFeedback.results.map(item => ({
      ...item,
      themes: JSON.parse(item.themes || '[]')
    }))
  };

  // Cache for 5 minutes
  await env.CACHE.put(cacheKey, JSON.stringify(analytics), { expirationTtl: 300 });

  return new Response(JSON.stringify(analytics), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

/**
 * Extract common themes from all feedback
 */
async function getThemes(request, env, corsHeaders) {
  const result = await env.DB.prepare('SELECT themes FROM feedback').all();
  
  const themeCounts = {};
  result.results.forEach(row => {
    const themes = JSON.parse(row.themes || '[]');
    themes.forEach(theme => {
      themeCounts[theme] = (themeCounts[theme] || 0) + 1;
    });
  });

  const sortedThemes = Object.entries(themeCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 20)
    .map(([theme, count]) => ({ theme, count }));

  return new Response(JSON.stringify({ themes: sortedThemes }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

/**
 * Analyse sentiment using Cloudflare Workers AI
 */
async function analyseSentiment(text, env) {
  try {
    const response = await env.AI.run('@cf/huggingface/distilbert-sst-2-int8', {
      text: text.substring(0, 500) // Limit for performance
    });

    // Map AI output to our schema
    const label = response[0].label.toLowerCase();
    const score = label === 'positive' ? response[0].score : -response[0].score;

    return {
      label: label === 'positive' ? 'positive' : label === 'negative' ? 'negative' : 'neutral',
      score: score
    };
  } catch (error) {
    console.error('Sentiment analysis error:', error);
    // Fallback to keyword-based analysis
    return fallbackSentiment(text);
  }
}

/**
 * Extract themes using AI text generation
 */
async function extractThemes(text, env) {
  try {
    const prompt = `Extract 2-3 key themes or topics from this feedback. Respond with only comma-separated keywords:\n\n${text.substring(0, 300)}`;
    
    const response = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 50
    });

    const themes = response.response
      .split(',')
      .map(t => t.trim().toLowerCase())
      .filter(t => t.length > 2 && t.length < 30)
      .slice(0, 3);

    return themes.length > 0 ? themes : extractKeywords(text);
  } catch (error) {
    console.error('Theme extraction error:', error);
    return extractKeywords(text);
  }
}

/**
 * Calculate urgency based on keywords and patterns
 */
function calculateUrgency(content, title) {
  const text = (title + ' ' + content).toLowerCase();
  
  // P0: Critical/Blocking
  const p0Keywords = ['critical', 'urgent', 'blocking', 'broken', 'down', 'outage', 'crash', 'security', 'data loss'];
  // P1: High priority
  const p1Keywords = ['important', 'asap', 'soon', 'bug', 'error', 'issue', 'problem'];
  // P2: Medium priority
  const p2Keywords = ['should', 'would like', 'improvement', 'enhancement'];
  // P3: Low priority
  const p3Keywords = ['nice to have', 'suggestion', 'feature request', 'idea'];

  let score = 30; // Default P2
  let label = 'p2';

  if (p0Keywords.some(kw => text.includes(kw))) {
    score = 95;
    label = 'p0';
  } else if (p1Keywords.some(kw => text.includes(kw))) {
    score = 70;
    label = 'p1';
  } else if (p3Keywords.some(kw => text.includes(kw))) {
    score = 15;
    label = 'p3';
  }

  return { label, score };
}

/**
 * Fallback sentiment analysis using keywords
 */
function fallbackSentiment(text) {
  const positive = ['love', 'great', 'excellent', 'amazing', 'perfect', 'thanks', 'appreciate'];
  const negative = ['hate', 'terrible', 'awful', 'broken', 'bad', 'worst', 'useless'];
  
  const lowerText = text.toLowerCase();
  const posCount = positive.filter(w => lowerText.includes(w)).length;
  const negCount = negative.filter(w => lowerText.includes(w)).length;

  if (posCount > negCount) return { label: 'positive', score: 0.7 };
  if (negCount > posCount) return { label: 'negative', score: -0.7 };
  return { label: 'neutral', score: 0 };
}

/**
 * Simple keyword extraction
 */
function extractKeywords(text) {
  const stopWords = new Set(['the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'but', 'in', 'with', 'to', 'for']);
  const words = text.toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 4 && !stopWords.has(w));
  
  const wordCounts = {};
  words.forEach(w => wordCounts[w] = (wordCounts[w] || 0) + 1);
  
  return Object.entries(wordCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([word]) => word);
}

/**
 * Seed database with mock data
 */
async function seedMockData(request, env, corsHeaders) {
  const mockFeedback = generateMockFeedback(50);
  
  let inserted = 0;
  for (const feedback of mockFeedback) {
    const sentiment = await analyseSentiment(feedback.content, env);
    const urgency = calculateUrgency(feedback.content, feedback.title);
    const themes = await extractThemes(feedback.content, env);

    await env.DB.prepare(`
      INSERT INTO feedback (source, title, content, author, sentiment, sentiment_score, urgency, urgency_score, themes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      feedback.source,
      feedback.title,
      feedback.content,
      feedback.author,
      sentiment.label,
      sentiment.score,
      urgency.label,
      urgency.score,
      JSON.stringify(themes)
    ).run();
    
    inserted++;
  }

  // Clear analytics cache
  await env.CACHE.delete('analytics:summary');

  return new Response(JSON.stringify({
    success: true,
    inserted: inserted,
    message: `Successfully seeded ${inserted} feedback items`
  }), {
    status: 201,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

/**
 * Generate realistic mock feedback data
 */
function generateMockFeedback(count) {
  const sources = ['support', 'discord', 'github', 'email', 'twitter', 'forum'];
  const templates = [
    { source: 'support', title: 'Website is loading very slowly', content: 'The dashboard takes over 30 seconds to load. This is blocking my work and affecting productivity.' },
    { source: 'discord', title: 'Love the new dashboard design!', content: 'Just wanted to say the new UI is beautiful and much easier to navigate. Great work team!' },
    { source: 'github', title: 'Bug: API returns 500 error', content: 'When calling /api/users with invalid token, getting 500 instead of 401. This should return proper error code.' },
    { source: 'email', title: 'Feature Request: Dark mode', content: 'Would love to have a dark mode option for the dashboard. Working late at night and bright UI hurts my eyes.' },
    { source: 'twitter', title: 'Documentation is outdated', content: 'Tried following the quick start guide but the API endpoints have changed. Please update docs!' },
    { source: 'forum', title: 'How to export data?', content: 'Is there a way to export all my data to CSV? I need to generate reports for my team.' },
    { source: 'support', title: 'URGENT: Cannot access account', content: 'I\'ve been locked out of my account for 2 hours. This is critical as I have a deadline today!' },
    { source: 'discord', title: 'Mobile app keeps crashing', content: 'The iOS app crashes every time I try to upload an image. Tried reinstalling but same issue.' },
    { source: 'github', title: 'Feature: Bulk operations', content: 'It would be great to have bulk delete and bulk edit features for managing large datasets.' },
    { source: 'email', title: 'Billing question', content: 'I was charged twice this month. Can someone from billing team please look into this?' },
    { source: 'twitter', title: 'Integration with Slack would be amazing', content: 'Would love to see Slack integration so we can get notifications directly in our workspace.' },
    { source: 'forum', title: 'Performance improvement suggestion', content: 'The search feature could be faster. Maybe add indexing or caching?' },
    { source: 'support', title: 'Data export not working', content: 'Clicked export button but nothing happens. Browser console shows a JavaScript error.' },
    { source: 'discord', title: 'Awesome customer support!', content: 'Shoutout to Sarah from support who helped me fix my issue in 5 minutes. Best support team ever!' },
    { source: 'github', title: 'Security concern: XSS vulnerability', content: 'Found potential XSS in the comment section. User input not properly sanitized. This is a security risk.' },
  ];

  const feedback = [];
  for (let i = 0; i < count; i++) {
    const template = templates[Math.floor(Math.random() * templates.length)];
    feedback.push({
      ...template,
      author: `User${Math.floor(Math.random() * 1000)}`
    });
  }

  return feedback;
}

/**
 * Serve the dashboard HTML
 */
function serveDashboard(corsHeaders) {
  const html = getDashboardHTML();
  return new Response(html, {
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/html;charset=UTF-8'
    }
  });
}

/**
 * Dashboard HTML with embedded CSS and JavaScript
 */
function getDashboardHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Feedback Insights Platform</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body class="bg-gray-50">
  <div class="min-h-screen">
    <!-- Header -->
    <header class="bg-white shadow-sm border-b border-gray-200">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div class="flex justify-between items-center">
          <div>
            <h1 class="text-2xl font-bold text-gray-900">Feedback Insights</h1>
            <p class="text-sm text-gray-500 mt-1">AI-Powered Multi-Channel Analysis</p>
          </div>
          <button onclick="seedData()" class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
            Generate Mock Data
          </button>
        </div>
      </div>
    </header>

    <!-- Main Content -->
    <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <!-- Stats Overview -->
      <div id="stats" class="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <div class="bg-white rounded-lg shadow p-6">
          <div class="text-sm font-medium text-gray-500">Total Feedback</div>
          <div class="mt-2 text-3xl font-bold text-gray-900" id="totalCount">--</div>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
          <div class="text-sm font-medium text-gray-500">Positive</div>
          <div class="mt-2 text-3xl font-bold text-green-600" id="positiveCount">--</div>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
          <div class="text-sm font-medium text-gray-500">Negative</div>
          <div class="mt-2 text-3xl font-bold text-red-600" id="negativeCount">--</div>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
          <div class="text-sm font-medium text-gray-500">Critical (P0)</div>
          <div class="mt-2 text-3xl font-bold text-orange-600" id="p0Count">--</div>
        </div>
      </div>

      <!-- Charts -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div class="bg-white rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-4">Sentiment Distribution</h2>
          <canvas id="sentimentChart"></canvas>
        </div>
        <div class="bg-white rounded-lg shadow p-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-4">Feedback by Source</h2>
          <canvas id="sourceChart"></canvas>
        </div>
      </div>

      <!-- Recent Feedback Table -->
      <div class="bg-white rounded-lg shadow">
        <div class="px-6 py-4 border-b border-gray-200">
          <h2 class="text-lg font-semibold text-gray-900">Recent Feedback</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Source</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Title</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sentiment</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Urgency</th>
                <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Themes</th>
              </tr>
            </thead>
            <tbody id="feedbackTable" class="bg-white divide-y divide-gray-200">
              <tr>
                <td colspan="5" class="px-6 py-4 text-center text-gray-500">Loading...</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </main>
  </div>

  <script>
    let sentimentChart, sourceChart;

    // Load analytics data
    async function loadAnalytics() {
      try {
        const response = await fetch('/api/analytics');
        const data = await response.json();

        // Update stats
        document.getElementById('totalCount').textContent = data.total;
        document.getElementById('positiveCount').textContent = data.sentiment.positive;
        document.getElementById('negativeCount').textContent = data.sentiment.negative;
        document.getElementById('p0Count').textContent = data.urgency.p0;

        // Update charts
        updateSentimentChart(data.sentiment);
        updateSourceChart(data.sources);

        // Update table
        updateFeedbackTable(data.recentFeedback);
      } catch (error) {
        console.error('Error loading analytics:', error);
      }
    }

    // Update sentiment chart
    function updateSentimentChart(sentiment) {
      const ctx = document.getElementById('sentimentChart').getContext('2d');
      
      if (sentimentChart) {
        sentimentChart.destroy();
      }

      sentimentChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: ['Positive', 'Neutral', 'Negative'],
          datasets: [{
            data: [sentiment.positive, sentiment.neutral, sentiment.negative],
            backgroundColor: ['#10b981', '#6b7280', '#ef4444']
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: true
        }
      });
    }

    // Update source chart
    function updateSourceChart(sources) {
      const ctx = document.getElementById('sourceChart').getContext('2d');
      
      if (sourceChart) {
        sourceChart.destroy();
      }

      sourceChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: Object.keys(sources),
          datasets: [{
            label: 'Feedback Count',
            data: Object.values(sources),
            backgroundColor: '#3b82f6'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          scales: {
            y: {
              beginAtZero: true
            }
          }
        }
      });
    }

    // Update feedback table
    function updateFeedbackTable(feedback) {
      const tbody = document.getElementById('feedbackTable');
      
      if (feedback.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="px-6 py-4 text-center text-gray-500">No feedback yet. Click "Generate Mock Data" to get started.</td></tr>';
        return;
      }

      tbody.innerHTML = feedback.map(item => \`
        <tr>
          <td class="px-6 py-4 whitespace-nowrap">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
              \${item.source}
            </span>
          </td>
          <td class="px-6 py-4">
            <div class="text-sm font-medium text-gray-900">\${item.title}</div>
            <div class="text-sm text-gray-500">\${item.content.substring(0, 80)}...</div>
          </td>
          <td class="px-6 py-4 whitespace-nowrap">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium \${getSentimentClass(item.sentiment)}">
              \${item.sentiment}
            </span>
          </td>
          <td class="px-6 py-4 whitespace-nowrap">
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium \${getUrgencyClass(item.urgency)}">
              \${item.urgency.toUpperCase()}
            </span>
          </td>
          <td class="px-6 py-4">
            <div class="flex flex-wrap gap-1">
              \${item.themes.map(theme => \`
                <span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">
                  \${theme}
                </span>
              \`).join('')}
            </div>
          </td>
        </tr>
      \`).join('');
    }

    // Get sentiment badge class
    function getSentimentClass(sentiment) {
      const classes = {
        'positive': 'bg-green-100 text-green-800',
        'neutral': 'bg-gray-100 text-gray-800',
        'negative': 'bg-red-100 text-red-800'
      };
      return classes[sentiment] || 'bg-gray-100 text-gray-800';
    }

    // Get urgency badge class
    function getUrgencyClass(urgency) {
      const classes = {
        'p0': 'bg-red-100 text-red-800',
        'p1': 'bg-orange-100 text-orange-800',
        'p2': 'bg-yellow-100 text-yellow-800',
        'p3': 'bg-blue-100 text-blue-800'
      };
      return classes[urgency] || 'bg-gray-100 text-gray-800';
    }

    // Seed mock data
    async function seedData() {
      if (!confirm('This will generate 50 mock feedback items. Continue?')) {
        return;
      }

      try {
        const response = await fetch('/api/seed', { method: 'POST' });
        const data = await response.json();
        alert(data.message);
        loadAnalytics();
      } catch (error) {
        console.error('Error seeding data:', error);
        alert('Failed to seed data. Please try again.');
      }
    }

    // Initial load
    loadAnalytics();

    // Refresh every 30 seconds
    setInterval(loadAnalytics, 30000);
  </script>
</body>
</html>`;
}
