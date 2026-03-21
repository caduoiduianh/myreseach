"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Trophy, ArrowLeft, RefreshCw, Download, FileCode, Globe, Server, Code, Shield, Activity, ChevronDown, ChevronUp } from "lucide-react"
import { CountdownTimer } from "@/components/countdown-timer"
import { StatsGraph } from "@/components/stats-graph"
import { useRouter } from "next/navigation"

type ServiceStatus = {
  web: boolean
  crypto: boolean
  reverse: boolean
}

type TeamScore = {
  _id: string
  team: string
  name?: string 
  score: number
  rank: number
  serviceStatus?: ServiceStatus
}

type PassivePointsStatus = {
  running: boolean
  nextRun: string | null
  lastRun: string | null
  pointsAwarded: number
  startedAt: string | null
}

export default function ScoreboardPage() {
  const [scores, setScores] = useState<TeamScore[]>([])
  const [loading, setLoading] = useState(true)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [passivePointsStatus, setPassivePointsStatus] = useState<PassivePointsStatus>({
    running: false,
    nextRun: null,
    lastRun: null,
    pointsAwarded: 0,
    startedAt: null,
  })
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null)
  
  const router = useRouter()

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await fetch("/api/check-auth")
        const data = await response.json()
        setIsAuthenticated(response.ok && data.authenticated)
      } catch (error) {
        console.error("Auth check error:", error)
        setIsAuthenticated(false)
      } finally {
        setIsLoading(false)
      }
    }
    checkAuth()
  }, [])

  const fetchScores = async () => {
    try {
      
      const response = await fetch("/api/scoreboard", { cache: 'no-store' }) 
      const data = await response.json()

      if (response.ok) {

        const rawScores = data.scores || data.teams || []
        const sortedScores = rawScores
          .sort((a: TeamScore, b: TeamScore) => b.score - a.score)
          .map((team: any, index: number) => ({
            _id: team._id || team.team,
            team: team.name || team.team,
            score: team.score,
            rank: index + 1,
            serviceStatus: team.serviceStatus 
          }))

        setScores(sortedScores)
        setLastUpdated(new Date())
      }
    } catch (error) {
      console.error("Failed to fetch scoreboard", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchScores()
    const intervalId = setInterval(fetchScores, 3000)
    return () => clearInterval(intervalId)
  }, [])


  const handleBackClick = () => {
    if (isAuthenticated) router.push("/dashboard")
    else router.push("/")
  }

  const toggleTeam = (teamId: string) => {
    setExpandedTeam(expandedTeam === teamId ? null : teamId)
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col">
      <header className="bg-gray-800 py-6 border-b border-gray-700">
        <div className="container mx-auto px-4">
          <h1 className="text-3xl font-bold text-center text-blue-400">Attack And Defense CTF Platform</h1>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-5xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <Button
              className="bg-slate-700 hover:bg-slate-600 text-white"
              onClick={handleBackClick}
              disabled={isLoading}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              {isLoading ? "Loading..." : isAuthenticated ? "Dashboard" : "Home"}
            </Button>

            <div className="flex items-center gap-3">
              <div className="text-xs text-gray-400 flex items-center gap-2 bg-gray-800 px-3 py-1.5 rounded-full border border-gray-700">
                  <Activity className="h-3 w-3 text-green-500 animate-pulse" />
                  Live Updating
              </div>
            </div>
          </div>

          <StatsGraph />

          <Card className="bg-gray-800 border-gray-700 mt-6 shadow-xl">
            <CardHeader className="border-b border-gray-700/50 pb-4">
              <div className="flex justify-between items-center">
                  <div>
                      <CardTitle className="text-2xl flex items-center gap-2">
                        <Trophy className="h-6 w-6 text-yellow-500" /> Live Scoreboard
                      </CardTitle>
                      <CardDescription className="text-gray-400 mt-1">
                        {lastUpdated ? `Last synced: ${lastUpdated.toLocaleTimeString()}` : "Loading data..."}
                      </CardDescription>
                  </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading && scores.length === 0 ? (
                <div className="text-center py-12">
                  <RefreshCw className="h-8 w-8 animate-spin mx-auto text-blue-500 mb-4" />
                  <p className="text-gray-400">Syncing battlefield data...</p>
                </div>
              ) : (
                <div className="overflow-hidden">
                  <div className="grid grid-cols-12 gap-4 px-6 py-3 bg-gray-900/50 text-xs font-bold text-gray-400 uppercase tracking-wider">
                      <div className="col-span-1 text-center">Rank</div>
                      <div className="col-span-4">Team</div>
                      <div className="col-span-5 text-center">Service Status (SLA)</div>
                      <div className="col-span-2 text-right">Score</div>
                  </div>

                  <div className="divide-y divide-gray-700/50">
                    {scores.map((team, index) => (
                      <div key={team.team} className="group transition-colors hover:bg-gray-700/20">

                        <div 
                           onClick={() => toggleTeam(team.team)}
                           className="grid grid-cols-12 gap-4 px-6 py-4 items-center cursor-pointer"
                        >
                            <div className="col-span-1 text-center">
                                {team.rank === 1 ? <span className="text-2xl">🥇</span> : 
                                 team.rank === 2 ? <span className="text-2xl">🥈</span> : 
                                 team.rank === 3 ? <span className="text-2xl">🥉</span> : 
                                 <span className="font-mono text-gray-500 font-bold">#{team.rank}</span>}
                            </div>

                            <div className="col-span-4 font-bold text-lg text-white flex items-center gap-2">
                                {team.team}
                                {expandedTeam === team.team ? <ChevronUp size={16} className="text-gray-500"/> : <ChevronDown size={16} className="text-gray-500 opacity-0 group-hover:opacity-100"/>}
                            </div>

                            <div className="col-span-5 flex justify-center gap-3">
                                <StatusBadge name="WEB" active={team.serviceStatus?.web} icon={<Globe size={12}/>} />
                                <StatusBadge name="CRY" active={team.serviceStatus?.crypto} icon={<Code size={12}/>} />
                                <StatusBadge name="REV" active={team.serviceStatus?.reverse} icon={<Server size={12}/>} />
                            </div>

                            <div className="col-span-2 text-right">
                                <span className={`text-2xl font-mono font-bold ${team.score < 0 ? 'text-red-400' : 'text-blue-400'}`}>
                                    {team.score.toLocaleString()}
                                </span>
                            </div>
                        </div>

                        {expandedTeam === team.team && (
                           <div className="bg-gray-900/40 border-t border-gray-700/50 p-6 pl-16 animate-in slide-in-from-top-2 fade-in duration-200">
                               <div className="flex items-center gap-2 mb-4 text-sm font-semibold text-blue-400 uppercase tracking-wide">
                                   <Shield size={16} /> Artifacts & Latest Patches
                               </div>
                               
                               <div className="flex flex-wrap gap-4">
                                   <DownloadButton 
                                      type="web" 
                                      team={team.team} 
                                      label="Source Code" 
                                      active={team.serviceStatus?.web} 
                                      color="green"
                                   />

                                   <DownloadButton 
                                      type="crypto" 
                                      team={team.team} 
                                      label="Script" 
                                      active={team.serviceStatus?.crypto} 
                                      color="purple"
                                   />

                                   <DownloadButton 
                                      type="rev" 
                                      team={team.team} 
                                      label="Binary" 
                                      active={team.serviceStatus?.reverse} 
                                      color="blue"
                                   />
                               </div>
                               <p className="text-xs text-gray-500 mt-3 italic">* Download is only available when the service is UP (Green).</p>
                           </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}

function StatusBadge({ name, active, icon }: { name: string; active?: boolean; icon: any }) {
  const isUp = active === true
  return (
    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold border transition-all ${
        isUp ? "bg-green-950/40 text-green-400 border-green-800/50" : "bg-red-950/40 text-red-400 border-red-800/50 opacity-60"
      }`}>
      {icon} {name}
    </div>
  )
}

function DownloadButton({ type, team, label, active, color }: { type: string, team: string, label: string, active?: boolean, color: string }) {
    const isAvailable = active === true;
    const colorClasses: {[key: string]: string} = {
        green: "text-green-400 border-green-500/30 bg-green-900/20 hover:bg-green-500 hover:text-white",
        blue: "text-blue-400 border-blue-500/30 bg-blue-900/20 hover:bg-blue-500 hover:text-white",
        purple: "text-purple-400 border-purple-500/30 bg-purple-900/20 hover:bg-purple-500 hover:text-white",
    };

    if (!isAvailable) {
        return (
            <Button disabled variant="outline" size="sm" className="opacity-50 cursor-not-allowed border-gray-700 bg-gray-800 text-gray-500">
                <span className="text-xs font-bold mr-2 uppercase">{type}</span>
                {label} (Unavailable)
            </Button>
        )
    }

    return (
        <a href={`/api/download?type=${type}&team=${team}`} target="_blank" rel="noopener noreferrer">
            <Button variant="outline" size="sm" className={`border bg-opacity-20 ${colorClasses[color]} transition-all`}>
                <span className="text-xs font-bold mr-2 uppercase bg-black/20 px-1.5 rounded">{type}</span>
                {label}
                <Download size={14} className="ml-2" />
            </Button>
        </a>
    )
}