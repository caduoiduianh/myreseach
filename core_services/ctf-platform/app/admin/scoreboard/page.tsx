"use client"

import { HillPanel } from "@/components/hill-panel"
import { rankTeams } from "@/lib/rules"
import { useState, useEffect } from "react"
import { AdminSidebar } from "@/components/admin/sidebar"
import { Trophy, RefreshCw, Globe, Server, Code, Activity, ChevronDown, ChevronUp, Download, Shield, Swords } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

type ServiceStatus = {
  web: boolean
  crypto: boolean
  reverse: boolean
}

type TeamScore = {
  _id: string
  name: string
  rank: number
  score: number
  serviceStatus?: ServiceStatus
}

export default function ScoreboardPage() {
  const [lastSync, setLastSync] = useState("")
  const [koth, setKoth] = useState(false)
  const [teams, setTeams] = useState<TeamScore[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null)

  const fetchScores = async () => {
    try {
      const response = await fetch("/api/admin/teams", { cache: "no-store" })
      if (response.ok) {
        const data = await response.json()
        if (data.success) {
          const sortedTeams = rankTeams<TeamScore>(data.teams)
          setKoth(data.mode === "koth")
          setTeams(sortedTeams)
          setLastSync(new Date().toLocaleTimeString())
        }
      }
    } catch (error) {
      console.error("Error fetching scoreboard:", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchScores()
    const interval = setInterval(fetchScores, 1000) 
    return () => clearInterval(interval)
  }, [])

  const toggleExpand = (teamId: string) => {
    if (expandedTeam === teamId) {
      setExpandedTeam(null)
    } else {
      setExpandedTeam(teamId)
    }
  }

  const totalTeams = teams.length
  const leadingScore = teams.length > 0 ? teams[0].score : 0
  const totalServicesUp = teams.reduce((acc, team) => {
     if (!team.serviceStatus) return acc;
     return acc + (team.serviceStatus.web ? 1 : 0) + (team.serviceStatus.crypto ? 1 : 0) + (team.serviceStatus.reverse ? 1 : 0)
  }, 0)

  return (
    <div className="min-h-screen bg-gray-900 text-white flex">
      <AdminSidebar />

      <div className="md:pl-64 flex-1 flex flex-col">
        <main className="flex-1 p-6">
          
          <div className="mb-8">
             <div className="flex justify-between items-end mb-6">
                <div>
                   <h1 className="text-3xl font-bold text-white flex items-center gap-2">
                     <Trophy className="h-8 w-8 text-yellow-500" /> Live Scoreboard
                   </h1>
                   <p className="text-gray-400 text-sm mt-1 flex items-center gap-2">
                      <Activity className="h-3 w-3 text-green-500 animate-pulse" />
                      {lastSync ? "Last updated " + lastSync : "Connecting…"}
                   </p>
                </div>
             </div>

             <div className="mb-4 flex flex-wrap gap-4 text-sm text-teal-300 underline">
               <a href="/api/admin/ledger">View score history</a>
               <a href="/api/admin/ledger?format=csv" download>Standings CSV</a>
               <a href="/api/admin/ledger?format=json" download>Full history JSON</a>
             </div>
             {!koth && <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card className="bg-gray-800 border-gray-700">
                  <CardContent className="p-4 flex items-center justify-between">
                     <div>
                        <p className="text-gray-400 text-sm font-medium">Top Score</p>
                        <h3 className="text-2xl font-bold text-purple-400">{leadingScore}</h3>
                     </div>
                     <Swords className="h-8 w-8 text-purple-500/50" />
                  </CardContent>
                </Card>
                <Card className="bg-gray-800 border-gray-700">
                  <CardContent className="p-4 flex items-center justify-between">
                     <div>
                        <p className="text-gray-400 text-sm font-medium">Services Online</p>
                        <h3 className="text-2xl font-bold text-green-400">{totalServicesUp} / {totalTeams * 3}</h3>
                     </div>
                     <Shield className="h-8 w-8 text-green-500/50" />
                  </CardContent>
                </Card>
             </div>}
          </div>

          {koth ? <HillPanel admin running={false} player={false} /> : loading && teams.length === 0 ? (
            <div className="text-center py-12">
              <RefreshCw className="h-8 w-8 animate-spin mx-auto text-purple-400 mb-4" />
              <p className="text-gray-400">Loading Metrics...</p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-12 gap-4 px-6 py-3 bg-gray-800/50 rounded-lg text-sm font-semibold text-gray-400 uppercase tracking-wider">
                 <div className="col-span-1 text-center">Rank</div>
                 <div className="col-span-4">Team</div>
                 <div className="col-span-4 text-center">Status</div>
                 <div className="col-span-2 text-right">Score</div>
                 <div className="col-span-1"></div>
              </div>

              {teams.map((team, index) => (
                <div key={team._id} className="group relative">
                  <div 
                    onClick={() => toggleExpand(team._id)}
                    className={`grid grid-cols-12 gap-4 px-6 py-4 items-center rounded-lg border border-gray-700 bg-gray-800 hover:bg-gray-750 transition-all cursor-pointer ${
                      expandedTeam === team._id ? 'rounded-b-none border-b-0 bg-gray-750' : 'hover:border-purple-500/50'
                    }`}
                  >
                    <div className="col-span-1 text-center font-bold text-lg">
                      {team.rank === 1 ? '🥇' : team.rank === 2 ? '🥈' : team.rank === 3 ? '🥉' : <span className="text-gray-500">#{team.rank}</span>}
                    </div>

                    <div className="col-span-4 font-bold text-white text-lg flex items-center gap-2">
                       {team.name}
                    </div>

                    <div className="col-span-4 flex justify-center gap-2">
                      <StatusBadge name="WEB" active={team.serviceStatus?.web} icon={<Globe size={12} />} />
                      <StatusBadge name="CRY" active={team.serviceStatus?.crypto} icon={<Code size={12} />} />
                      <StatusBadge name="REV" active={team.serviceStatus?.reverse} icon={<Server size={12} />} />
                    </div>

                    <div className="col-span-2 text-right">
                       <span className={`text-xl font-mono font-bold ${team.score < 0 ? 'text-red-400' : 'text-green-400'}`}>
                          {team.score}
                       </span>
                    </div>

                    <div className="col-span-1 flex justify-end text-gray-500">
                       {expandedTeam === team._id ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                    </div>
                  </div>

                  {expandedTeam === team._id && (
                    <div className="bg-gray-800/50 border border-t-0 border-gray-700 rounded-b-lg p-6 animate-in fade-in slide-in-from-top-2">
                       <h4 className="text-sm font-semibold text-blue-400 mb-4 flex items-center gap-2 uppercase tracking-wide">
                          <Shield size={16} /> Original challenge files
                       </h4>
                       
                       <div className="flex flex-wrap gap-4">
                          <a href={`/api/download?type=rev`} target="_blank" rel="noopener noreferrer">
                              <Button variant="outline" size="sm" className="bg-gray-900 border-gray-700 text-gray-300 hover:text-white hover:border-blue-500">
                                 <span className="text-xs bg-blue-900/50 text-blue-400 px-1.5 py-0.5 rounded mr-2">Reverse</span>
                                 C source
                                 <Download size={14} className="ml-2" />
                              </Button>
                          </a>

                          <a href={`/api/download?type=web`} target="_blank" rel="noopener noreferrer">
                              <Button variant="outline" size="sm" className="bg-gray-900 border-gray-700 text-gray-300 hover:text-white hover:border-green-500">
                                 <span className="text-xs bg-green-900/50 text-green-400 px-1.5 py-0.5 rounded mr-2">Web Exploitation</span>
                                 Source Code
                                 <Download size={14} className="ml-2" />
                              </Button>
                          </a>
                          
                          <a href={`/api/download?type=crypto`} target="_blank" rel="noopener noreferrer">
                              <Button variant="outline" size="sm" className="bg-gray-900 border-gray-700 text-gray-300 hover:text-white hover:border-purple-500">
                                 <span className="text-xs bg-purple-900/50 text-purple-400 px-1.5 py-0.5 rounded mr-2">Crypto</span>
                                 Crypto Script
                                 <Download size={14} className="ml-2" />
                              </Button>
                          </a>
                       </div>
                       
                       <p className="text-xs text-gray-500 mt-3 italic">
                          All teams receive the same original files. Team patches are private.
                       </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

function StatusBadge({ name, active, icon }: { name: string; active?: boolean; icon: any }) {
  const isUp = active === true
  return (
    <div
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-bold border transition-all ${
        isUp
          ? "bg-green-950/40 text-green-400 border-green-800/50 shadow-[0_0_10px_rgba(74,222,128,0.1)]"
          : "bg-red-950/40 text-red-400 border-red-800/50 shadow-[0_0_10px_rgba(248,113,113,0.1)]"
      }`}
    >
      {icon} {name}
    </div>
  )
}