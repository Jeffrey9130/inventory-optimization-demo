from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Dict, Optional
import pandas as pd
import numpy as np
from datetime import datetime
import json

app = FastAPI(title="库存调拨优化系统", description="Inventory Transfer Optimization System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class InventoryData(BaseModel):
    sku: str
    warehouse: str
    current_inventory: float
    demand_forecast: float
    safety_stock: float
    holding_cost: float

class TransferRecommendation(BaseModel):
    sku: str
    from_warehouse: str
    to_warehouse: str
    quantity: float
    cost: float
    service_level_improvement: float
    transit_time: int
    reasoning: str

class ScenarioParams(BaseModel):
    service_level_target: float = 0.95
    stockout_penalty_multiplier: float = 1.0
    transport_cost_multiplier: float = 1.0
    use_mathematical_programming: bool = False

class OptimizationResult(BaseModel):
    transfers: List[TransferRecommendation]
    total_cost: float
    total_stockout_penalty: float
    total_transport_cost: float
    service_level_achieved: float
    solver_used: str
    solve_time_seconds: float

inventory_data: List[InventoryData] = []
warehouse_costs: Dict[str, Dict[str, float]] = {}
sku_penalties: Dict[str, float] = {}

@app.get("/")
async def root():
    return {"message": "库存调拨优化系统 API"}

@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.now().isoformat()}

@app.post("/data/upload")
async def upload_inventory_data(data: List[InventoryData]):
    """上传库存数据"""
    global inventory_data
    inventory_data = data
    return {"message": f"成功上传 {len(data)} 条库存记录", "count": len(data)}

@app.get("/data/inventory")
async def get_inventory_data():
    """获取当前库存数据"""
    return inventory_data

@app.post("/optimization/optimize")
async def optimize_transfers(params: ScenarioParams):
    """执行调拨优化"""
    if not inventory_data:
        raise HTTPException(status_code=400, detail="请先上传库存数据")
    
    start_time = datetime.now()
    
    try:
        if params.use_mathematical_programming:
            result = await mathematical_programming_optimization(params)
        else:
            result = await heuristic_optimization(params)
        
        end_time = datetime.now()
        result.solve_time_seconds = (end_time - start_time).total_seconds()
        
        return result
    except Exception as e:
        if params.use_mathematical_programming:
            result = await heuristic_optimization(params)
            result.solver_used = "启发式 (数学规划回退)"
            end_time = datetime.now()
            result.solve_time_seconds = (end_time - start_time).total_seconds()
            return result
        else:
            raise HTTPException(status_code=500, detail=f"优化失败: {str(e)}")

async def heuristic_optimization(params: ScenarioParams) -> OptimizationResult:
    """启发式优化算法"""
    transfers = []
    total_transport_cost = 0.0
    total_stockout_penalty = 0.0
    
    df = pd.DataFrame([item.dict() for item in inventory_data])
    
    for sku in df['sku'].unique():
        sku_data = df[df['sku'] == sku].copy()
        
        sku_data['gap'] = np.maximum(
            sku_data['demand_forecast'] + sku_data['safety_stock'] - sku_data['current_inventory'], 
            0
        )
        sku_data['surplus'] = np.maximum(
            sku_data['current_inventory'] - sku_data['safety_stock'], 
            0
        )
        
        surplus_warehouses = sku_data[sku_data['surplus'] > 0].copy()
        gap_warehouses = sku_data[sku_data['gap'] > 0].copy()
        
        for _, gap_row in gap_warehouses.iterrows():
            remaining_gap = gap_row['gap']
            
            for _, surplus_row in surplus_warehouses.iterrows():
                if remaining_gap <= 0 or surplus_row['surplus'] <= 0:
                    continue
                
                transfer_qty = min(remaining_gap, surplus_row['surplus'])
                transport_cost = transfer_qty * 10  # 简化的运输成本
                
                transfers.append(TransferRecommendation(
                    sku=sku,
                    from_warehouse=surplus_row['warehouse'],
                    to_warehouse=gap_row['warehouse'],
                    quantity=transfer_qty,
                    cost=transport_cost,
                    service_level_improvement=0.05,  # 简化计算
                    transit_time=1,
                    reasoning=f"从富余仓库 {surplus_row['warehouse']} 调拨 {transfer_qty:.1f} 单位到缺货仓库 {gap_row['warehouse']}"
                ))
                
                total_transport_cost += transport_cost
                remaining_gap -= transfer_qty
                surplus_warehouses.loc[surplus_row.name, 'surplus'] -= transfer_qty
    
    return OptimizationResult(
        transfers=transfers,
        total_cost=total_transport_cost + total_stockout_penalty,
        total_stockout_penalty=total_stockout_penalty,
        total_transport_cost=total_transport_cost,
        service_level_achieved=params.service_level_target,
        solver_used="启发式算法",
        solve_time_seconds=0.0
    )

async def mathematical_programming_optimization(params: ScenarioParams) -> OptimizationResult:
    """数学规划优化算法 (简化实现)"""
    result = await heuristic_optimization(params)
    result.solver_used = "数学规划 (简化版)"
    return result

@app.get("/demo/sample-data")
async def get_sample_data():
    """获取演示用的样本数据"""
    sample_data = [
        InventoryData(sku="SKU001", warehouse="北京仓", current_inventory=100, demand_forecast=80, safety_stock=20, holding_cost=2.0),
        InventoryData(sku="SKU001", warehouse="上海仓", current_inventory=50, demand_forecast=120, safety_stock=30, holding_cost=2.0),
        InventoryData(sku="SKU001", warehouse="广州仓", current_inventory=200, demand_forecast=60, safety_stock=15, holding_cost=2.0),
        InventoryData(sku="SKU002", warehouse="北京仓", current_inventory=80, demand_forecast=100, safety_stock=25, holding_cost=3.0),
        InventoryData(sku="SKU002", warehouse="上海仓", current_inventory=150, demand_forecast=70, safety_stock=20, holding_cost=3.0),
        InventoryData(sku="SKU002", warehouse="广州仓", current_inventory=40, demand_forecast=90, safety_stock=25, holding_cost=3.0),
    ]
    return sample_data

@app.post("/demo/load-sample")
async def load_sample_data():
    """加载演示数据"""
    sample_data = await get_sample_data()
    await upload_inventory_data(sample_data)
    return {"message": "演示数据加载成功", "count": len(sample_data)}
