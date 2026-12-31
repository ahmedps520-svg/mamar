# Trains the foot finder on the output of generate.js, on a normal CPU.
#   python train.py <steps> <output.pkl> [start.pkl]
import jax,jax.numpy as jnp,numpy as np,sys,time,glob,pickle
from jax import lax
steps=int(sys.argv[1]);out=sys.argv[2];warm=sys.argv[3] if len(sys.argv)>3 else None
X=np.concatenate([np.fromfile(f,np.uint8).reshape(-1,128,96,3) for f in sorted(glob.glob('train_*.rgb'))])
Y=np.concatenate([np.fromfile(f,np.float32).reshape(-1,2,3) for f in sorted(glob.glob('train_*.lab'))])
Xv=np.fromfile('check.rgb',np.uint8).reshape(-1,128,96,3);Yv=np.fromfile('check.lab',np.float32).reshape(-1,2,3)
print(X.shape,flush=True)
GW,GH=24,32
def init(k):
    def c(k,s,i,o,z=1.):return [z*jax.random.normal(k,(s,s,i,o))*np.sqrt(2/(s*s*i)),jnp.zeros(o)]
    ks=jax.random.split(k,10)
    return [c(ks[0],5,3,12),c(ks[1],3,12,24),c(ks[2],3,24,32),c(ks[3],3,32,40),c(ks[4],3,40,40),c(ks[5],1,40,32),c(ks[6],3,32,32),c(ks[7],1,32,24),c(ks[8],3,24,24),c(ks[9],1,24,3,.1)]
def conv(x,p,s=1):
    return lax.conv_general_dilated(x,p[0],(s,s),'SAME' if s==1 else [((p[0].shape[0]-1)//2,(p[0].shape[0]-1)//2-0)]*2,dimension_numbers=('NHWC','HWIO','NHWC'))+p[1]
def up(x):return jnp.repeat(jnp.repeat(x,2,1),2,2)
R=jax.nn.relu
def net(P,x):
    m=x.mean((1,2,3),keepdims=True);s=x.std((1,2,3),keepdims=True);x=(x-m)/(s+8)
    a=R(conv(x,P[0],2));b=R(conv(a,P[1],2));c=R(conv(b,P[2],2));d=R(conv(c,P[3],2));e=R(conv(d,P[4]))+d
    f=R(up(conv(e,P[5]))+c);g=R(conv(f,P[6]));h=R(up(conv(g,P[7]))+b);i=R(conv(h,P[8]));o=conv(i,P[9])
    maps=o[...,:2].reshape(x.shape[0],-1,2);null=o[...,2].mean((1,2))[:,None,None]*jnp.ones((1,1,2))
    return jnp.concatenate([maps,null],1)
gy,gx=np.mgrid[0:GH,0:GW]
def target(y):
    d=((gx+.5)/GW-y[...,1,None,None])**2*(GW**2)+((gy+.5)/GH-y[...,2,None,None])**2*(GH**2)
    t=jnp.exp(-d/(2*.7**2));t=t.reshape(*t.shape[:2],-1);t=t/(t.sum(-1,keepdims=True)+1e-9)
    on=y[...,0,None];return jnp.concatenate([t*on,1-on],-1)
def loss(P,x,y):
    lp=jax.nn.log_softmax(net(P,x),1);return -(target(y).transpose(0,2,1)*lp).sum(1).mean()
def aug(k,x,y):
    k1,k2,k3,k4,k5,k6=jax.random.split(k,6);n=x.shape[0];x=x.astype(jnp.float32)
    fl=jax.random.bernoulli(k1,.5,(n,));x=jnp.where(fl[:,None,None,None],x[:,:,::-1],x)
    yf=y[:,::-1].at[...,1].set(1-y[:,::-1][...,1]);y=jnp.where(fl[:,None,None],yf,y)
    perm=jax.vmap(lambda k:jax.random.permutation(k,3))(jax.random.split(k2,n));do=jax.random.bernoulli(k3,.25,(n,1));perm=jnp.where(do,perm,jnp.arange(3))
    x=jnp.take_along_axis(x,perm[:,None,None,:],3)
    g=jax.random.uniform(k4,(n,1,1,1));x=jnp.where(jax.random.bernoulli(k5,.12,(n,1,1,1)),x.mean(3,keepdims=True),x)
    x=x*(1+.3*(jax.random.uniform(k6,(n,1,1,3))-.5))
    return jnp.clip(x,0,255),y
def adam(P,G,M,V,t,lr):
    M=jax.tree.map(lambda m,g:.9*m+.1*g,M,G);V=jax.tree.map(lambda v,g:.999*v+.001*g*g,V,G)
    P=jax.tree.map(lambda p,m,v:p-lr*(m/(1-.9**t)/(jnp.sqrt(v/(1-.999**t))+1e-8)+1e-4*p),P,M,V);return P,M,V
@jax.jit
def step(P,M,V,E,t,k,x,y,lr):
    x,y=aug(k,x,y);l,G=jax.value_and_grad(loss)(P,x,y);P,M,V=adam(P,G,M,V,t,lr)
    E=jax.tree.map(lambda e,p:.998*e+.002*p,E,P);return P,M,V,E,l
@jax.jit
def predict(P,x):
    q=jax.nn.softmax(net(P,x.astype(jnp.float32)),1);return q
def decode(q):
    m=q[:,:-1].reshape(-1,GH,GW,2);out=[]
    for a in m:
        r=[]
        for c in range(2):
            b=a[...,c];j,i=np.unravel_index(b.argmax(),b.shape);w=b[max(0,j-1):j+2,max(0,i-1):i+2];yy,xx=np.mgrid[max(0,j-1):min(GH,j+2),max(0,i-1):min(GW,i+2)]
            r.append(((w*(xx+.5)).sum()/w.sum()/GW,(w*(yy+.5)).sum()/w.sum()/GH,w.sum()))
        out.append(r)
    return np.array(out)
if __name__=='__main__':
    P=init(jax.random.PRNGKey(0)) if not warm else pickle.load(open(warm,'rb'))
    P=jax.tree.map(jnp.asarray,P);print('params',sum(p.size for p in jax.tree.leaves(P)))
    M=jax.tree.map(jnp.zeros_like,P);V=M;E=P;r=np.random.default_rng(0);B=64;t0=time.time();tot=0
    for t in range(1,steps+1):
        i=r.integers(0,len(X),B);lr=2.5e-3*min(1,t/200)*(.5+.5*np.cos(np.pi*t/steps))+1e-5
        P,M,V,E,l=step(P,M,V,E,t,jax.random.PRNGKey(t),X[i],Y[i],lr);tot+=float(l)
        if t%500==0 or t==20:
            d=np.concatenate([decode(np.asarray(predict(E,Xv[j:j+100]))) for j in range(0,len(Xv),100)]);on=Yv[...,0]>0
            e=np.hypot((d[...,0]-Yv[...,1])*320,(d[...,1]-Yv[...,2])*427)[on]
            print(t,f'{time.time()-t0:.0f}s loss {tot/500:.3f} val median {np.median(e):.1f}px  <20px {(e<20).mean():.3f} seen {d[...,2][on].mean():.2f} empty {d[...,2][~on].mean():.2f}',flush=True);tot=0
            pickle.dump(jax.tree.map(np.asarray,E),open(out,'wb'))
