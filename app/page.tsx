'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import parseLLMJson from '@/lib/jsonParser'
import { uploadAndTrainDocument, getDocuments, deleteDocuments, validateFile } from '@/lib/ragKnowledgeBase'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { FiSend, FiPlus, FiShoppingBag, FiChevronDown, FiChevronUp, FiUpload, FiFile, FiTrash2, FiX, FiCpu, FiPackage, FiDollarSign, FiStar, FiInfo, FiAlertCircle, FiCheck, FiLoader, FiDatabase } from 'react-icons/fi'

const AGENT_ID = '69919c33caa3b7ad40e71572'
const RAG_ID = '69919c21869797813b092356'

interface Recommendation {
  product_name?: string
  price?: string
  key_feature?: string
  description?: string
  details?: string
}

interface ParsedResponse {
  message?: string
  recommendations?: Recommendation[]
  is_greeting?: boolean
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  recommendations: Recommendation[]
  isGreeting: boolean
  timestamp: string
}

interface KBDocument {
  fileName: string
  fileType?: string
  status?: string
}

const QUICK_CHIPS = [
  'Electronics',
  'Services',
  'Budget options',
  'Top rated',
  'New arrivals',
]

const SAMPLE_MESSAGES: ChatMessage[] = [
  {
    id: 'sample-1',
    role: 'agent',
    content: 'Welcome to Product Advisor! I can help you find the perfect products based on your needs. What are you looking for today?',
    recommendations: [],
    isGreeting: true,
    timestamp: '10:00 AM',
  },
  {
    id: 'sample-2',
    role: 'user',
    content: 'I need a good laptop for graphic design under $1500',
    recommendations: [],
    isGreeting: false,
    timestamp: '10:01 AM',
  },
  {
    id: 'sample-3',
    role: 'agent',
    content: 'Great choice! Here are some top laptops perfect for graphic design within your budget:',
    recommendations: [
      {
        product_name: 'MacBook Air M2',
        price: '$1,199',
        key_feature: 'Apple M2 chip with 10-core GPU',
        description: 'Excellent color accuracy and performance for creative work with all-day battery life.',
        details: 'Features a stunning 13.6-inch Liquid Retina display with P3 wide color support. 8GB unified memory and 256GB SSD. Fanless design for silent operation. Supports external displays up to 6K resolution.',
      },
      {
        product_name: 'ASUS ProArt StudioBook 16',
        price: '$1,399',
        key_feature: 'OLED 4K HDR display with Pantone validation',
        description: 'Professional-grade color accuracy ideal for designers and creatives.',
        details: 'AMD Ryzen 7 processor with NVIDIA GeForce RTX 3060. 16GB DDR5 RAM and 512GB PCIe SSD. ASUS Dial creative control for intuitive adjustments. MIL-STD-810H military-grade durability.',
      },
      {
        product_name: 'Dell XPS 15',
        price: '$1,349',
        key_feature: '15.6-inch OLED InfinityEdge display',
        description: 'Stunning display with excellent build quality and portability.',
        details: 'Intel Core i7-13700H with Intel Iris Xe Graphics. 16GB DDR5 RAM and 512GB SSD. 100% DCI-P3 and 100% sRGB color gamut. CNC machined aluminum and carbon fiber construction.',
      },
    ],
    isGreeting: false,
    timestamp: '10:01 AM',
  },
  {
    id: 'sample-4',
    role: 'user',
    content: 'Tell me more about the MacBook Air M2',
    recommendations: [],
    isGreeting: false,
    timestamp: '10:03 AM',
  },
  {
    id: 'sample-5',
    role: 'agent',
    content: 'The MacBook Air M2 is an outstanding choice for graphic design. It combines the power of Apple\'s M2 chip with a beautiful Liquid Retina display that supports the P3 wide color gamut, ensuring your designs look exactly as intended. The fanless design means complete silence while you work, and the battery lasts up to 18 hours. It weighs just 2.7 pounds, making it incredibly portable for on-the-go creative work.',
    recommendations: [
      {
        product_name: 'MacBook Air M2',
        price: '$1,199',
        key_feature: 'Apple M2 chip with 10-core GPU',
        description: 'The perfect balance of power, portability, and display quality for creative professionals.',
        details: '13.6-inch Liquid Retina display with 500 nits brightness and P3 wide color. 8-core CPU and 10-core GPU. Up to 24GB unified memory option. MagSafe charging, two Thunderbolt ports. 1080p FaceTime HD camera. Spatial Audio with Dolby Atmos support.',
      },
    ],
    isGreeting: false,
    timestamp: '10:03 AM',
  },
]

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-4 py-3">
      <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '0ms' }} />
      <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '150ms' }} />
      <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '300ms' }} />
    </div>
  )
}

function ProductCard({ rec, index }: { rec: Recommendation; index: number }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="mt-2 rounded-xl border border-border/60 bg-white/75 backdrop-blur-md shadow-sm hover:shadow-md transition-all duration-300 overflow-hidden">
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <FiPackage className="w-4 h-4 text-primary flex-shrink-0" />
              <span className="font-semibold text-sm text-foreground tracking-tight">
                {rec?.product_name ?? 'Unnamed Product'}
              </span>
            </div>
            {rec?.key_feature && (
              <div className="flex items-center gap-1.5 mt-1.5">
                <FiStar className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                <span className="text-xs text-muted-foreground">{rec.key_feature}</span>
              </div>
            )}
          </div>
          {rec?.price && (
            <Badge variant="secondary" className="bg-primary/10 text-primary border-0 font-semibold text-sm flex-shrink-0 whitespace-nowrap">
              <FiDollarSign className="w-3 h-3 mr-0.5" />
              {rec.price.replace('$', '')}
            </Badge>
          )}
        </div>
        {rec?.description && (
          <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{rec.description}</p>
        )}
        {rec?.details && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1 mt-2 text-xs font-medium text-primary hover:text-primary/80 transition-colors"
          >
            {expanded ? <FiChevronUp className="w-3.5 h-3.5" /> : <FiChevronDown className="w-3.5 h-3.5" />}
            {expanded ? 'Show less' : 'Learn more'}
          </button>
        )}
      </div>
      {expanded && rec?.details && (
        <div className="px-4 pb-4 pt-0">
          <Separator className="mb-3" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            {renderMarkdown(rec.details)}
          </div>
        </div>
      )}
    </div>
  )
}

function KnowledgeBasePanel({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  const [documents, setDocuments] = useState<KBDocument[]>([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchDocs = useCallback(async () => {
    setLoading(true)
    try {
      const result = await getDocuments(RAG_ID)
      if (result?.success && Array.isArray(result?.documents)) {
        setDocuments(result.documents.map((d) => ({
          fileName: d?.fileName ?? 'Unknown',
          fileType: d?.fileType ?? '',
          status: d?.status ?? 'active',
        })))
      }
    } catch {
      // silently handle
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (isOpen) {
      fetchDocs()
    }
  }, [isOpen, fetchDocs])

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const validation = validateFile(file)
    if (!validation.valid) {
      setStatusMsg({ type: 'error', text: validation.error ?? 'Invalid file type' })
      return
    }
    setUploading(true)
    setStatusMsg(null)
    try {
      const result = await uploadAndTrainDocument(RAG_ID, file)
      if (result?.success) {
        setStatusMsg({ type: 'success', text: `"${file.name}" uploaded and training started.` })
        await fetchDocs()
      } else {
        setStatusMsg({ type: 'error', text: result?.error ?? 'Upload failed.' })
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Network error during upload.' })
    }
    setUploading(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleDelete = async (fileName: string) => {
    setStatusMsg(null)
    try {
      const result = await deleteDocuments(RAG_ID, [fileName])
      if (result?.success) {
        setStatusMsg({ type: 'success', text: `"${fileName}" deleted.` })
        setDocuments((prev) => prev.filter((d) => d.fileName !== fileName))
      } else {
        setStatusMsg({ type: 'error', text: result?.error ?? 'Delete failed.' })
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Network error.' })
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end">
      <div className="absolute inset-0 bg-black/20 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm h-full bg-white/90 backdrop-blur-xl border-l border-border shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <FiDatabase className="w-4 h-4 text-primary" />
            <h2 className="font-semibold text-sm tracking-tight">Knowledge Base</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-muted transition-colors">
            <FiX className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <div className="p-4 border-b border-border">
          <p className="text-xs text-muted-foreground mb-3">Upload product catalogs (PDF, DOCX, TXT) to enhance recommendations.</p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={handleUpload}
            className="hidden"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="w-full gap-2 border-dashed border-2 border-primary/30 hover:border-primary/60 hover:bg-primary/5 transition-all"
          >
            {uploading ? (
              <>
                <FiLoader className="w-4 h-4 animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <FiUpload className="w-4 h-4" />
                <span>Upload Document</span>
              </>
            )}
          </Button>
        </div>

        {statusMsg && (
          <div className={cn('mx-4 mt-3 p-2.5 rounded-lg text-xs flex items-start gap-2', statusMsg.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200')}>
            {statusMsg.type === 'success' ? <FiCheck className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /> : <FiAlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />}
            <span>{statusMsg.text}</span>
          </div>
        )}

        <ScrollArea className="flex-1 p-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <FiLoader className="w-5 h-5 animate-spin text-primary" />
            </div>
          ) : documents.length === 0 ? (
            <div className="text-center py-8">
              <FiFile className="w-8 h-8 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground">No documents uploaded yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {documents.map((doc, i) => (
                <div key={`${doc.fileName}-${i}`} className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border/50">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <FiFile className="w-4 h-4 text-primary flex-shrink-0" />
                    <span className="text-xs truncate">{doc.fileName}</span>
                  </div>
                  <button
                    onClick={() => handleDelete(doc.fileName)}
                    className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors flex-shrink-0"
                  >
                    <FiTrash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  )
}

export default function Page() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [showSampleData, setShowSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [showKBPanel, setShowKBPanel] = useState(false)
  const [chipsDismissed, setChipsDismissed] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const displayMessages = showSampleData ? SAMPLE_MESSAGES : messages
  const showChips = !chipsDismissed && messages.length === 0 && !showSampleData

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [displayMessages, isLoading])

  const generateId = () => {
    return Math.random().toString(36).substring(2, 15)
  }

  const getTimestamp = () => {
    const now = new Date()
    return now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }

  const handleSend = async (text?: string) => {
    const messageText = text ?? inputValue.trim()
    if (!messageText || isLoading) return

    setChipsDismissed(true)
    setInputValue('')

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      content: messageText,
      recommendations: [],
      isGreeting: false,
      timestamp: getTimestamp(),
    }
    setMessages((prev) => [...prev, userMsg])

    setIsLoading(true)
    setActiveAgentId(AGENT_ID)

    try {
      const result = await callAIAgent(messageText, AGENT_ID)

      let parsed: ParsedResponse | null = null
      const responseData = result?.response?.result || result?.response?.message || result?.response || ''

      if (typeof responseData === 'string') {
        parsed = parseLLMJson(responseData) as ParsedResponse | null
      } else if (typeof responseData === 'object' && responseData !== null) {
        parsed = responseData as ParsedResponse
      }

      if (!parsed && result?.response) {
        if (typeof result.response === 'string') {
          parsed = parseLLMJson(result.response) as ParsedResponse | null
        } else {
          parsed = result.response as unknown as ParsedResponse
        }
      }

      const agentMessage = parsed?.message || 'I apologize, I could not process that request. Please try again.'
      const recommendations = Array.isArray(parsed?.recommendations) ? parsed.recommendations : []
      const isGreeting = parsed?.is_greeting === true

      const agentMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        content: agentMessage,
        recommendations,
        isGreeting,
        timestamp: getTimestamp(),
      }
      setMessages((prev) => [...prev, agentMsg])
    } catch {
      const errorMsg: ChatMessage = {
        id: generateId(),
        role: 'agent',
        content: 'Sorry, I encountered an error while processing your request. Please try again.',
        recommendations: [],
        isGreeting: false,
        timestamp: getTimestamp(),
      }
      setMessages((prev) => [...prev, errorMsg])
    }

    setIsLoading(false)
    setActiveAgentId(null)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const handleNewChat = () => {
    setMessages([])
    setChipsDismissed(false)
    setInputValue('')
    setShowSampleData(false)
  }

  return (
    <div className="flex flex-col h-screen w-full overflow-hidden font-sans">
      {/* Header */}
      <header className="flex-shrink-0 flex items-center justify-between px-4 md:px-6 py-3 bg-white/75 backdrop-blur-xl border-b border-border/60 shadow-sm z-20">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-md shadow-primary/20">
            <FiShoppingBag className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-semibold tracking-tight text-foreground leading-tight">Product Advisor</h1>
            <p className="text-[10px] text-muted-foreground leading-tight">AI-powered product recommendations</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 mr-2">
            <Switch
              id="sample-toggle"
              checked={showSampleData}
              onCheckedChange={setShowSampleData}
            />
            <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer whitespace-nowrap">Sample Data</Label>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowKBPanel(true)}
            className="gap-1.5 text-xs bg-white/60 hover:bg-white/80 border-border/60"
          >
            <FiDatabase className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Knowledge Base</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleNewChat}
            className="gap-1.5 text-xs bg-white/60 hover:bg-white/80 border-border/60"
          >
            <FiPlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </Button>
        </div>
      </header>

      {/* Chat Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 md:px-6 py-6">
          {/* Welcome state */}
          {displayMessages.length === 0 && !isLoading && (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-5">
                <FiShoppingBag className="w-8 h-8 text-primary" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight text-foreground mb-2">Welcome to Product Advisor</h2>
              <p className="text-sm text-muted-foreground max-w-md mb-6 leading-relaxed">
                I can help you discover the perfect products for your needs. Describe what you are looking for, and I will provide personalized recommendations with detailed information.
              </p>
              {showChips && (
                <div className="flex flex-wrap gap-2 justify-center max-w-md">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      onClick={() => handleSend(chip)}
                      className="px-4 py-2 rounded-full text-sm font-medium bg-white/80 backdrop-blur-sm border border-border/60 text-foreground hover:bg-primary/10 hover:border-primary/40 hover:text-primary transition-all duration-200 shadow-sm hover:shadow-md active:scale-95"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Messages */}
          {displayMessages.map((msg) => (
            <div
              key={msg.id}
              className={cn('mb-4 flex', msg.role === 'user' ? 'justify-end' : 'justify-start')}
            >
              {msg.role === 'agent' && (
                <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center flex-shrink-0 mr-3 mt-1 shadow-sm shadow-primary/20">
                  <FiCpu className="w-4 h-4 text-white" />
                </div>
              )}
              <div className={cn('max-w-[85%] md:max-w-[75%]', msg.role === 'user' ? 'order-1' : 'order-2')}>
                <div
                  className={cn(
                    'rounded-2xl px-4 py-3 text-sm leading-relaxed',
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground rounded-br-md shadow-md shadow-primary/15'
                      : 'bg-white/75 backdrop-blur-md border border-border/50 text-foreground rounded-bl-md shadow-sm'
                  )}
                >
                  {renderMarkdown(msg.content)}
                </div>
                {msg.role === 'agent' && Array.isArray(msg.recommendations) && msg.recommendations.length > 0 && (
                  <div className="mt-2 space-y-2">
                    {msg.recommendations.map((rec, idx) => (
                      <ProductCard key={`${msg.id}-rec-${idx}`} rec={rec} index={idx} />
                    ))}
                  </div>
                )}
                <span className={cn('text-[10px] text-muted-foreground mt-1 block', msg.role === 'user' ? 'text-right' : 'text-left')}>
                  {msg.timestamp}
                </span>
              </div>
            </div>
          ))}

          {/* Typing Indicator */}
          {isLoading && (
            <div className="mb-4 flex justify-start">
              <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center flex-shrink-0 mr-3 mt-1 shadow-sm shadow-primary/20">
                <FiCpu className="w-4 h-4 text-white" />
              </div>
              <div className="bg-white/75 backdrop-blur-md border border-border/50 rounded-2xl rounded-bl-md shadow-sm">
                <TypingIndicator />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Input Bar */}
      <div className="flex-shrink-0 border-t border-border/60 bg-white/75 backdrop-blur-xl px-4 md:px-6 py-3 z-20">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-2">
            <Input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe what you are looking for..."
              disabled={isLoading || showSampleData}
              className="flex-1 bg-white/80 border-border/60 rounded-xl h-11 text-sm placeholder:text-muted-foreground/60 focus-visible:ring-primary/30"
            />
            <Button
              onClick={() => handleSend()}
              disabled={!inputValue.trim() || isLoading || showSampleData}
              size="icon"
              className="h-11 w-11 rounded-xl bg-primary hover:bg-primary/90 shadow-md shadow-primary/20 transition-all duration-200 flex-shrink-0"
            >
              {isLoading ? (
                <FiLoader className="w-4 h-4 animate-spin" />
              ) : (
                <FiSend className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Agent Info Footer */}
      <div className="flex-shrink-0 bg-white/50 backdrop-blur-sm border-t border-border/40 px-4 py-2">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
            <div className={cn('w-1.5 h-1.5 rounded-full', activeAgentId ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400')} />
            <span className="font-medium">Product Recommendation Agent</span>
            <span className="opacity-50">|</span>
            <span>{activeAgentId ? 'Processing...' : 'Ready'}</span>
          </div>
          <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <FiInfo className="w-3 h-3" />
            <span>ID: {AGENT_ID.slice(0, 8)}...</span>
          </div>
        </div>
      </div>

      {/* Knowledge Base Panel */}
      <KnowledgeBasePanel isOpen={showKBPanel} onClose={() => setShowKBPanel(false)} />
    </div>
  )
}
