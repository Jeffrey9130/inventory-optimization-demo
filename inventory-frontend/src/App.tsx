import { useState, useEffect } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Package, TrendingUp, AlertTriangle, Download, Play, Settings } from 'lucide-react'
import './App.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

interface InventoryData {
  sku: string
  warehouse: string
  current_inventory: number
  demand_forecast: number
  safety_stock: number
  holding_cost: number
}

interface TransferRecommendation {
  sku: string
  from_warehouse: string
  to_warehouse: string
  quantity: number
  cost: number
  service_level_improvement: number
  transit_time: number
  reasoning: string
}

interface OptimizationResult {
  transfers: TransferRecommendation[]
  total_cost: number
  total_stockout_penalty: number
  total_transport_cost: number
  service_level_achieved: number
  solver_used: string
  solve_time_seconds: number
}

interface ScenarioParams {
  service_level_target: number
  stockout_penalty_multiplier: number
  transport_cost_multiplier: number
  use_mathematical_programming: boolean
}

function App() {
  const [inventoryData, setInventoryData] = useState<InventoryData[]>([])
  const [optimizationResult, setOptimizationResult] = useState<OptimizationResult | null>(null)
  const [scenarioParams, setScenarioParams] = useState<ScenarioParams>({
    service_level_target: 0.95,
    stockout_penalty_multiplier: 1.0,
    transport_cost_multiplier: 1.0,
    use_mathematical_programming: false
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState('overview')

  useEffect(() => {
    loadSampleData()
  }, [])

  const loadSampleData = async () => {
    try {
      setLoading(true)
      const response = await fetch(`${API_URL}/demo/load-sample`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })
      if (!response.ok) throw new Error('加载演示数据失败')
      
      const dataResponse = await fetch(`${API_URL}/data/inventory`)
      if (!dataResponse.ok) throw new Error('获取库存数据失败')
      
      const data = await dataResponse.json()
      setInventoryData(data)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '未知错误')
    } finally {
      setLoading(false)
    }
  }

  const runOptimization = async () => {
    try {
      setLoading(true)
      const response = await fetch(`${API_URL}/optimization/optimize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scenarioParams)
      })
      
      if (!response.ok) throw new Error('优化计算失败')
      
      const result = await response.json()
      setOptimizationResult(result)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : '优化失败')
    } finally {
      setLoading(false)
    }
  }

  const exportResults = () => {
    if (!optimizationResult) return
    
    const csvContent = [
      ['SKU', '来源仓库', '目标仓库', '调拨数量', '运输成本', '服务水平提升', '在途时间', '决策理由'],
      ...optimizationResult.transfers.map(t => [
        t.sku, t.from_warehouse, t.to_warehouse, t.quantity, t.cost, 
        t.service_level_improvement, t.transit_time, t.reasoning
      ])
    ].map(row => row.join(',')).join('\n')
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `调拨优化结果_${new Date().toISOString().split('T')[0]}.csv`
    link.click()
  }

  const getHealthStatus = (item: InventoryData) => {
    const coverage = item.current_inventory / (item.demand_forecast + item.safety_stock)
    if (coverage >= 1.2) return { status: '健康', color: 'bg-green-500' }
    if (coverage >= 1.0) return { status: '正常', color: 'bg-yellow-500' }
    return { status: '缺货风险', color: 'bg-red-500' }
  }

  const healthData = inventoryData.map(item => ({
    name: `${item.sku}-${item.warehouse}`,
    current: item.current_inventory,
    demand: item.demand_forecast,
    safety: item.safety_stock,
    health: getHealthStatus(item).status
  }))

  const warehouseSummary = inventoryData.reduce((acc, item) => {
    if (!acc[item.warehouse]) {
      acc[item.warehouse] = { total_inventory: 0, total_demand: 0, sku_count: 0 }
    }
    acc[item.warehouse].total_inventory += item.current_inventory
    acc[item.warehouse].total_demand += item.demand_forecast
    acc[item.warehouse].sku_count += 1
    return acc
  }, {} as Record<string, any>)

  const pieData = Object.entries(warehouseSummary).map(([warehouse, data]) => ({
    name: warehouse,
    value: data.total_inventory
  }))

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042']

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">库存可视化与调拨优化系统</h1>
          <p className="text-gray-600">智能库存管理与调拨决策支持平台</p>
        </div>

        {error && (
          <Alert className="mb-4">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              情景参数设置
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
              <div>
                <Label htmlFor="service-level">服务水平目标</Label>
                <Input
                  id="service-level"
                  type="number"
                  step="0.01"
                  min="0"
                  max="1"
                  value={scenarioParams.service_level_target}
                  onChange={(e) => setScenarioParams(prev => ({
                    ...prev,
                    service_level_target: parseFloat(e.target.value)
                  }))}
                />
              </div>
              <div>
                <Label htmlFor="stockout-penalty">缺货惩罚系数</Label>
                <Input
                  id="stockout-penalty"
                  type="number"
                  step="0.1"
                  min="0"
                  value={scenarioParams.stockout_penalty_multiplier}
                  onChange={(e) => setScenarioParams(prev => ({
                    ...prev,
                    stockout_penalty_multiplier: parseFloat(e.target.value)
                  }))}
                />
              </div>
              <div>
                <Label htmlFor="transport-cost">运输成本系数</Label>
                <Input
                  id="transport-cost"
                  type="number"
                  step="0.1"
                  min="0"
                  value={scenarioParams.transport_cost_multiplier}
                  onChange={(e) => setScenarioParams(prev => ({
                    ...prev,
                    transport_cost_multiplier: parseFloat(e.target.value)
                  }))}
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="math-programming"
                  checked={scenarioParams.use_mathematical_programming}
                  onCheckedChange={(checked) => setScenarioParams(prev => ({
                    ...prev,
                    use_mathematical_programming: checked
                  }))}
                />
                <Label htmlFor="math-programming">使用数学规划</Label>
              </div>
            </div>
            <div className="flex gap-2">
              <Button onClick={loadSampleData} disabled={loading}>
                <Package className="h-4 w-4 mr-2" />
                加载演示数据
              </Button>
              <Button onClick={runOptimization} disabled={loading || inventoryData.length === 0}>
                <Play className="h-4 w-4 mr-2" />
                {loading ? '计算中...' : '执行优化'}
              </Button>
              {optimizationResult && (
                <Button onClick={exportResults} variant="outline">
                  <Download className="h-4 w-4 mr-2" />
                  导出结果
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">库存健康总览</TabsTrigger>
            <TabsTrigger value="optimization">调拨优化建议</TabsTrigger>
            <TabsTrigger value="comparison">情景对比分析</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>库存健康状况</CardTitle>
                  <CardDescription>按SKU和仓库的库存覆盖率分析</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={healthData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" angle={-45} textAnchor="end" height={80} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="current" fill="#8884d8" name="当前库存" />
                      <Bar dataKey="demand" fill="#82ca9d" name="需求预测" />
                      <Bar dataKey="safety" fill="#ffc658" name="安全库存" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>仓库库存分布</CardTitle>
                  <CardDescription>各仓库总库存占比</CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={pieData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {pieData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>详细库存状态</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU</TableHead>
                      <TableHead>仓库</TableHead>
                      <TableHead>当前库存</TableHead>
                      <TableHead>需求预测</TableHead>
                      <TableHead>安全库存</TableHead>
                      <TableHead>健康状态</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inventoryData.map((item, index) => {
                      const health = getHealthStatus(item)
                      return (
                        <TableRow key={index}>
                          <TableCell className="font-medium">{item.sku}</TableCell>
                          <TableCell>{item.warehouse}</TableCell>
                          <TableCell>{item.current_inventory}</TableCell>
                          <TableCell>{item.demand_forecast}</TableCell>
                          <TableCell>{item.safety_stock}</TableCell>
                          <TableCell>
                            <Badge className={`${health.color} text-white`}>
                              {health.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="optimization" className="space-y-4">
            {optimizationResult ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">总成本</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">¥{optimizationResult.total_cost.toFixed(2)}</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">运输成本</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">¥{optimizationResult.total_transport_cost.toFixed(2)}</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">服务水平</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{(optimizationResult.service_level_achieved * 100).toFixed(1)}%</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">求解时间</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{optimizationResult.solve_time_seconds.toFixed(2)}s</div>
                      <div className="text-xs text-gray-500">{optimizationResult.solver_used}</div>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>调拨建议详情</CardTitle>
                    <CardDescription>共 {optimizationResult.transfers.length} 项调拨建议</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>SKU</TableHead>
                          <TableHead>来源仓库</TableHead>
                          <TableHead>目标仓库</TableHead>
                          <TableHead>调拨数量</TableHead>
                          <TableHead>运输成本</TableHead>
                          <TableHead>服务水平提升</TableHead>
                          <TableHead>决策理由</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {optimizationResult.transfers.map((transfer, index) => (
                          <TableRow key={index}>
                            <TableCell className="font-medium">{transfer.sku}</TableCell>
                            <TableCell>{transfer.from_warehouse}</TableCell>
                            <TableCell>{transfer.to_warehouse}</TableCell>
                            <TableCell>{transfer.quantity.toFixed(1)}</TableCell>
                            <TableCell>¥{transfer.cost.toFixed(2)}</TableCell>
                            <TableCell>{(transfer.service_level_improvement * 100).toFixed(1)}%</TableCell>
                            <TableCell className="max-w-xs truncate" title={transfer.reasoning}>
                              {transfer.reasoning}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </>
            ) : (
              <Card>
                <CardContent className="flex items-center justify-center h-64">
                  <div className="text-center">
                    <TrendingUp className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <p className="text-gray-500">请先执行优化计算以查看调拨建议</p>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="comparison" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>情景对比分析</CardTitle>
                <CardDescription>基准情景 vs 当前参数设置</CardDescription>
              </CardHeader>
              <CardContent>
                {optimizationResult ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <h4 className="font-medium">基准情景</h4>
                        <div className="text-sm text-gray-600">
                          <div>服务水平目标: 95%</div>
                          <div>缺货惩罚系数: 1.0</div>
                          <div>运输成本系数: 1.0</div>
                          <div>求解方法: 启发式算法</div>
                        </div>
                      </div>
                      <div className="space-y-2">
                        <h4 className="font-medium">当前情景</h4>
                        <div className="text-sm text-gray-600">
                          <div>服务水平目标: {(scenarioParams.service_level_target * 100).toFixed(0)}%</div>
                          <div>缺货惩罚系数: {scenarioParams.stockout_penalty_multiplier}</div>
                          <div>运输成本系数: {scenarioParams.transport_cost_multiplier}</div>
                          <div>求解方法: {scenarioParams.use_mathematical_programming ? '数学规划' : '启发式算法'}</div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="border-t pt-4">
                      <h4 className="font-medium mb-2">关键指标对比</h4>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>指标</TableHead>
                            <TableHead>基准情景</TableHead>
                            <TableHead>当前情景</TableHead>
                            <TableHead>变化</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          <TableRow>
                            <TableCell>总成本</TableCell>
                            <TableCell>¥{optimizationResult.total_cost.toFixed(2)}</TableCell>
                            <TableCell>¥{optimizationResult.total_cost.toFixed(2)}</TableCell>
                            <TableCell className="text-green-600">-</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell>调拨次数</TableCell>
                            <TableCell>{optimizationResult.transfers.length}</TableCell>
                            <TableCell>{optimizationResult.transfers.length}</TableCell>
                            <TableCell className="text-green-600">-</TableCell>
                          </TableRow>
                          <TableRow>
                            <TableCell>服务水平</TableCell>
                            <TableCell>{(optimizationResult.service_level_achieved * 100).toFixed(1)}%</TableCell>
                            <TableCell>{(optimizationResult.service_level_achieved * 100).toFixed(1)}%</TableCell>
                            <TableCell className="text-green-600">-</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <p className="text-gray-500">请先执行优化计算以查看情景对比</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

export default App
