import numpy as np
from scipy.optimize import linprog
T=96; dt=.25; factor=.885; rates={'peak':8.05,'semi':5.02,'off':2.18}; br={'peak':223.6,'semi':166.9,'off':44.7}; C=120
h=np.arange(T)/4; period=np.where(h<9,'off',np.where(h<16,'semi',np.where(h<22,'peak','semi'))); r=np.array([rates[p] for p in period]); fixed=40+15*((h>=11)&(h<12)); active=(h>=8)&(h<18); margins=np.stack([np.where((h>=13)&(h<15),670,550),np.full(T,450),np.full(T,200)],axis=1)
def evaluate(u):
 p=fixed+40*u.sum(axis=1); d={s:float(max(p[period==s])) for s in rates}; excess={s:max(0,v-C) for s,v in d.items()}; prev=0; fee=0
 def G(x):return 2*min(x,12)+3*max(0,x-12)
 for s in ['peak','semi','off']:
  new=max(prev,excess[s]); fee+=br[s]*(G(new)-G(prev)); prev=new
 energy=float(np.sum(p*r*dt)); revenue=float(np.sum(u*margins*dt)); basic=C*223.6/30
 return dict(profit=revenue-factor*(energy+basic+fee/30),revenue=revenue,kWh=float(sum(p)*dt),energyCost=energy*factor,basicCost=basic*factor,overageMonthly=fee*factor,overageDaily=fee/30*factor,demand=d,production=(u.sum(axis=0)*100*dt).tolist())
# 3 dispatch values per slot; 3 cumulative exceedances z and 3 above 10% auxiliary w
N=T*3+6; c=np.zeros(N); c[:T*3]=((40*r[:,None]*factor-margins)*dt).reshape(-1); weights=np.array([br['peak']-br['semi'],br['semi']-br['off'],br['off']])*factor/30
c[-6:-3]=2*weights;c[-3:]=weights
A=[];b=[]
def row(items,rhs):
 a=np.zeros(N)
 for i,v in items:a[i]=v
 A.append(a);b.append(rhs)
for t in range(T):
 k=['peak','semi','off'].index(period[t]); row([(3*t+i,40) for i in range(3)]+[(T*3+k,-1)], C-fixed[t])
for j in range(2):row([(T*3+j,1),(T*3+j+1,-1)],0)
for j in range(3):row([(T*3+j,1),(T*3+3+j,-1)],12)
row([(3*t+2,25) for t in range(T)],600);row([(3*t+2,-25) for t in range(T)],-500);row([(i,-25) for i in range(T*3)],-2400)
res=linprog(c,A_ub=A,b_ub=b,bounds=[(0,1) if active[t] else (0,0) for t in range(T) for _ in range(3)]+[(0,None)]*6,method='highs'); assert res.success
u=res.x[:T*3].reshape(T,3); base=np.zeros((T,3));base[active,:2]=1;base[(h>=8)&(h<14),2]=1
print('baseline',evaluate(base));print('opt',evaluate(u)); print('schedule');
for t in range(T):
 if t==0 or not np.allclose(u[t],u[t-1]):print(h[t],u[t].tolist())
import json
from pathlib import Path
directory=Path(__file__).parent
level=json.loads((directory/'LEVEL01.json').read_text(encoding='utf-8'))
(directory/'reference_results.json').write_text(json.dumps({'levelConfigVersion':level['levelConfigVersion'],'tariffVersion':level['tariff']['id'],'note':'Provisional scenario values; continuous LP, 15-minute slots, replay validation needed in game.','baseline':evaluate(base),'reference':evaluate(u),'referenceSchedule':[{'minute':int(t*15),'u':u[t].round(10).tolist()} for t in range(T) if t==0 or not np.allclose(u[t],u[t-1])]},ensure_ascii=False,indent=2),encoding='utf-8')
