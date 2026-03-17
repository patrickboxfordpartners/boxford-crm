'use client'

import { useState } from 'react'

interface AnalysisResult {
  sentiment: 'positive' | 'neutral' | 'negative'
  sentiment_score: number
  intent: string
  urgency: 'high' | 'medium' | 'low'
  key_points: string[]
  concerns: string[]
  questions: string[]
  suggested_response: string
  response_tone: string
  next_steps: string[]
}

export function ConversationAnalyzer() {
  const [conversation, setConversation] = useState('')
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleAnalyze() {
    if (!conversation.trim()) return

    setLoading(true)
    setError(null)
    setAnalysis(null)

    try {
      // Simulate analysis (in production, this would call an AI service)
      await new Promise(resolve => setTimeout(resolve, 1500))

      const mockAnalysis: AnalysisResult = analyzeConversation(conversation)
      setAnalysis(mockAnalysis)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis failed')
    } finally {
      setLoading(false)
    }
  }

  function analyzeConversation(text: string): AnalysisResult {
    const lowercaseText = text.toLowerCase()

    // Sentiment analysis
    const positiveWords = ['interested', 'love', 'great', 'perfect', 'excited', 'thank']
    const negativeWords = ['concerned', 'worried', 'problem', 'issue', 'unfortunately']
    const positiveCount = positiveWords.filter(w => lowercaseText.includes(w)).length
    const negativeCount = negativeWords.filter(w => lowercaseText.includes(w)).length

    let sentiment: 'positive' | 'neutral' | 'negative'
    let sentiment_score: number

    if (positiveCount > negativeCount) {
      sentiment = 'positive'
      sentiment_score = 0.7 + (positiveCount * 0.1)
    } else if (negativeCount > positiveCount) {
      sentiment = 'negative'
      sentiment_score = 0.3 - (negativeCount * 0.1)
    } else {
      sentiment = 'neutral'
      sentiment_score = 0.5
    }

    // Intent detection
    let intent = 'general_inquiry'
    if (lowercaseText.includes('buy') || lowercaseText.includes('purchase')) intent = 'buyer_intent'
    if (lowercaseText.includes('sell') || lowercaseText.includes('list')) intent = 'seller_intent'
    if (lowercaseText.includes('valuation') || lowercaseText.includes('worth')) intent = 'valuation_request'
    if (lowercaseText.includes('showing') || lowercaseText.includes('view')) intent = 'showing_request'

    // Urgency detection
    const urgentWords = ['asap', 'urgent', 'immediately', 'soon', 'quickly']
    const hasUrgent = urgentWords.some(w => lowercaseText.includes(w))
    const urgency: 'high' | 'medium' | 'low' = hasUrgent ? 'high' : text.includes('?') ? 'medium' : 'low'

    // Extract key points
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 10)
    const key_points = sentences.slice(0, 3).map(s => s.trim())

    // Identify concerns (sentences with negative words)
    const concerns = sentences.filter(s =>
      negativeWords.some(w => s.toLowerCase().includes(w))
    ).slice(0, 3)

    // Extract questions
    const questions = sentences.filter(s => s.includes('?')).slice(0, 3)

    // Generate suggested response
    let suggested_response = ''
    let response_tone = 'professional and warm'

    if (intent === 'buyer_intent') {
      suggested_response = "Thank you for reaching out! I'd love to help you find the perfect property. Based on your message, it sounds like you're looking for [specific details from their inquiry]. I have several properties that might be a great fit. Would you be available for a quick call to discuss your needs in more detail?"
      response_tone = 'enthusiastic and helpful'
    } else if (intent === 'seller_intent') {
      suggested_response = "I appreciate you thinking of me for your home sale! I'd be happy to provide a comprehensive market analysis for your property. The current market conditions in your area are [favorable/competitive], and I have a proven track record of helping sellers maximize their return. Can we schedule a time to walk through your home and discuss your timeline?"
      response_tone = 'confident and consultative'
    } else if (intent === 'valuation_request') {
      suggested_response = "Great question! I'd be happy to provide a complimentary home valuation. To give you the most accurate assessment, I'll need to consider recent comparable sales, current market trends, and your home's unique features. Would you prefer a quick online estimate to start, or would you like me to schedule an in-person walkthrough?"
      response_tone = 'informative and helpful'
    } else {
      suggested_response = "Thank you for your message. I'd be happy to help! Based on what you've shared, [reference their key points]. Let me know the best way to reach you, and we can discuss this further."
      response_tone = 'friendly and responsive'
    }

    // Generate next steps
    const next_steps: string[] = []
    if (urgency === 'high') {
      next_steps.push('Respond within 1 hour')
      next_steps.push('Offer immediate phone call')
    } else {
      next_steps.push('Respond within 4 hours')
    }

    if (intent === 'buyer_intent') {
      next_steps.push('Send relevant property listings')
      next_steps.push('Schedule buyer consultation')
    } else if (intent === 'seller_intent') {
      next_steps.push('Prepare CMA (Comparative Market Analysis)')
      next_steps.push('Schedule home walkthrough')
    }

    next_steps.push('Add to CRM follow-up sequence')

    return {
      sentiment,
      sentiment_score: Math.max(0, Math.min(1, sentiment_score)),
      intent,
      urgency,
      key_points,
      concerns,
      questions,
      suggested_response,
      response_tone,
      next_steps,
    }
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Conversation Analyzer</h1>
        <p className="text-sm text-gray-500">
          AI-powered analysis of email and text conversations with suggested responses
        </p>
      </div>

      {/* Input */}
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">
          Paste conversation or message
        </label>
        <textarea
          value={conversation}
          onChange={(e) => setConversation(e.target.value)}
          placeholder="Paste an email, text message, or conversation thread here..."
          className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-blue-500 focus:outline-none"
          rows={8}
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-gray-500">{conversation.length} characters</span>
          <button
            onClick={handleAnalyze}
            disabled={loading || !conversation.trim()}
            className="rounded-lg bg-blue-600 px-6 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Analyzing...' : 'Analyze'}
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Results */}
      {analysis && (
        <div className="space-y-4">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className={`rounded-lg border p-4 ${getSentimentColor(analysis.sentiment)}`}>
              <div className="text-sm font-medium opacity-75">Sentiment</div>
              <div className="mt-1 text-2xl font-bold capitalize">{analysis.sentiment}</div>
              <div className="mt-1 text-sm opacity-75">{Math.round(analysis.sentiment_score * 100)}%</div>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-700">
              <div className="text-sm font-medium opacity-75">Intent</div>
              <div className="mt-1 text-lg font-bold">{formatIntent(analysis.intent)}</div>
            </div>
            <div className={`rounded-lg border p-4 ${getUrgencyColor(analysis.urgency)}`}>
              <div className="text-sm font-medium opacity-75">Urgency</div>
              <div className="mt-1 text-2xl font-bold capitalize">{analysis.urgency}</div>
            </div>
            <div className="rounded-lg border border-purple-200 bg-purple-50 p-4 text-purple-700">
              <div className="text-sm font-medium opacity-75">Response Tone</div>
              <div className="mt-1 text-sm font-bold">{analysis.response_tone}</div>
            </div>
          </div>

          {/* Key Points */}
          {analysis.key_points.length > 0 && (
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-3 font-semibold text-gray-900">Key Points</h3>
              <ul className="space-y-2">
                {analysis.key_points.map((point, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <span className="text-blue-600">•</span>
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Concerns & Questions */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {analysis.concerns.length > 0 && (
              <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
                <h3 className="mb-3 font-semibold text-yellow-900">Concerns</h3>
                <ul className="space-y-2">
                  {analysis.concerns.map((concern, i) => (
                    <li key={i} className="text-sm text-yellow-800">⚠ {concern}</li>
                  ))}
                </ul>
              </div>
            )}
            {analysis.questions.length > 0 && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                <h3 className="mb-3 font-semibold text-blue-900">Questions Asked</h3>
                <ul className="space-y-2">
                  {analysis.questions.map((question, i) => (
                    <li key={i} className="text-sm text-blue-800">? {question}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Suggested Response */}
          <div className="rounded-lg border border-green-200 bg-green-50 p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="font-semibold text-green-900">Suggested Response</h3>
              <button
                onClick={() => navigator.clipboard.writeText(analysis.suggested_response)}
                className="rounded bg-green-600 px-3 py-1 text-xs font-medium text-white hover:bg-green-700"
              >
                Copy
              </button>
            </div>
            <p className="text-sm text-green-800">{analysis.suggested_response}</p>
          </div>

          {/* Next Steps */}
          <div className="rounded-lg border border-gray-200 bg-white p-4">
            <h3 className="mb-3 font-semibold text-gray-900">Recommended Next Steps</h3>
            <ol className="space-y-2">
              {analysis.next_steps.map((step, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="font-medium text-blue-600">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  )
}

function getSentimentColor(sentiment: string): string {
  if (sentiment === 'positive') return 'bg-green-50 text-green-700 border-green-200'
  if (sentiment === 'negative') return 'bg-red-50 text-red-700 border-red-200'
  return 'bg-gray-50 text-gray-700 border-gray-200'
}

function getUrgencyColor(urgency: string): string {
  if (urgency === 'high') return 'bg-red-50 text-red-700 border-red-200'
  if (urgency === 'medium') return 'bg-yellow-50 text-yellow-700 border-yellow-200'
  return 'bg-gray-50 text-gray-700 border-gray-200'
}

function formatIntent(intent: string): string {
  return intent.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}
