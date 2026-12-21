#!/usr/bin/env python3
"""Контраст WCAG 2.x для токенов AKRA Academy и подбор оттенка того же тона (HSL) до нужного порога."""
import colorsys, sys
def lum(h):
    r,g,b=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    f=lambda c: c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
    return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)
def cr(a,b):
    la,lb=sorted([lum(a),lum(b)],reverse=True); return (la+0.05)/(lb+0.05)
def hx(r,g,b): return '#%02X%02X%02X'%tuple(round(x*255) for x in (r,g,b))
def adjust(fg,bg,target,darker=True):
    r,g,b=[int(fg[i:i+2],16)/255 for i in (1,3,5)]; h,l,s=colorsys.rgb_to_hls(r,g,b)
    while cr(hx(*colorsys.hls_to_rgb(h,l,s)),bg)<target and 0<l<1:
        l=l-0.005 if darker else l+0.005
    return hx(*colorsys.hls_to_rgb(h,max(0,min(1,l)),s))
if __name__=='__main__':
    for a,b in zip(sys.argv[1::2],sys.argv[2::2]): print(a,b,round(cr(a,b),2))
