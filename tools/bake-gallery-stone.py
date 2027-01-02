#!/usr/bin/env python3
"""离线烘焙普通展厅的 1024² 石纹反照率贴图。

贴图是 4 m × 4 m 的连续铺装，分成 4 × 4 块 1 m × 1 m 的石砖；每块保留原来
js/meshes.js 里 gyStoneDisplay 的独立取石偏移、镜像、云斑、色温、两层矿脉、
方解石细丝、砖块明暗与 4 mm 灰缝。这里只烘焙「石面反照率」（显示域 RGB），
不使用灯具 rawLamp；灯池、日光和门外溢光仍由运行时着色器实时叠加。

每一项子像素按原 GLSL 的 float32 公式重算，2×2 超采样后取平均写入最终
1024² 像素。最终贴图以 NoColorSpace 原样读取，避免 sRGB 二次解码改变原来的
显示域配色。

用法：
    python tools/bake-gallery-stone.py [输出 PNG 路径]

默认输出 textures/gallery-stone-1024.png。
需要 Python 3、numpy、Pillow。改了原程序石算法后要重新运行本脚本。
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUT = ROOT / "textures" / "gallery-stone-1024.png"

F32 = np.float32
GRID = 4          # 4 × 4 块 1 m 石砖
TILE_PX = 256     # 最终每块 256 px
SUPERSAMPLE = 2   # 每块 512² 子像素，下采样到 256²
T = 1.0


def fract(x):
    return x - np.floor(x)


def smoothstep(e0, e1, x):
    t = np.clip((x - F32(e0)) / F32(e1 - e0), F32(0.0), F32(1.0))
    return t * t * (F32(3.0) - F32(2.0) * t)


def gy_hash(px, py, seed):
    """与 meshes.js 的 gyHash(vec2 p, float seed) 同式，逐运算保持 float32。"""
    x = fract(fract(px * F32(0.1031)))
    y = fract(fract(py * F32(0.1030)))
    z = fract(fract(F32(seed) * F32(0.0973)))
    # p3 += dot(p3, p3.yxz + 33.33)
    d = x * (y + F32(33.33)) + y * (x + F32(33.33)) + z * (z + F32(33.33))
    x = x + d
    y = y + d
    z = z + d
    # fract((p3.xxy + p3.yxx) * p3.zyx).xy
    first = fract((x + y) * z)
    second = fract((x + x) * y)
    return first, second


def gy_noise(px, py, seed):
    ix = np.floor(px)
    iy = np.floor(py)
    fx = px - ix
    fy = py - iy
    ux = fx * fx * fx * (fx * (fx * F32(6.0) - F32(15.0)) + F32(10.0))
    uy = fy * fy * fy * (fy * (fy * F32(6.0) - F32(15.0)) + F32(10.0))

    def grad(ox, oy, dx, dy):
        hx, hy = gy_hash(ix + F32(ox), iy + F32(oy), seed)
        return (hx * F32(2.0) - F32(1.0)) * dx + (hy * F32(2.0) - F32(1.0)) * dy

    a = grad(0, 0, fx, fy)
    b = grad(1, 0, fx - F32(1.0), fy)
    c = grad(0, 1, fx, fy - F32(1.0))
    d = grad(1, 1, fx - F32(1.0), fy - F32(1.0))
    ab = a + (b - a) * ux
    cd = c + (d - c) * ux
    return (ab + (cd - ab) * uy) * F32(1.41)


def gy_fbm(px, py, seed, octaves):
    # 与 gyFbm2/3/4 一致：每个倍频都用原始 p 乘各自的频率再加固定偏移，
    # 不能把上一倍频的平移继续带入下一倍频（那会把细纹整体挪走）。
    total = gy_noise(px, py, seed)
    norm = F32(1.0)
    if octaves >= 2:
        amp = F32(0.5)
        qx = px * F32(2.02) + F32(7.13)
        qy = py * F32(2.02) - F32(3.71)
        total = total + amp * gy_noise(qx, qy, F32(seed) + F32(131.0))
        norm = norm + amp
    if octaves >= 3:
        amp = F32(0.25)
        qx = px * F32(4.0804) + F32(14.26)
        qy = py * F32(4.0804) - F32(7.42)
        total = total + amp * gy_noise(qx, qy, F32(seed) + F32(262.0))
        norm = norm + amp
    if octaves >= 4:
        amp = F32(0.125)
        qx = px * F32(8.242408) + F32(21.39)
        qy = py * F32(8.242408) - F32(11.13)
        total = total + amp * gy_noise(qx, qy, F32(seed) + F32(393.0))
        norm = norm + amp
    return total / norm


def fbm2(px, py, seed):
    return gy_fbm(px, py, seed, 2)


def fbm3(px, py, seed):
    return gy_fbm(px, py, seed, 3)


def fbm4(px, py, seed):
    return gy_fbm(px, py, seed, 4)


def tile_albedo(tx, ty):
    """烘焙世界格 (tx,ty) 的一块 1 m 石砖；返回 (256,256,3) float32，行顶为局部 y=1。"""
    sub = TILE_PX * SUPERSAMPLE
    centre = (np.arange(sub, dtype=np.float32) + F32(0.5)) / F32(sub)
    # 局部 y 与 PNG 的行方向相反：子像素最上行的局部 y 接近 1。
    lx = centre[None, :] * F32(T)
    ly = (F32(1.0) - centre[:, None]) * F32(T)
    lx = np.broadcast_to(lx, (sub, sub))
    ly = np.broadcast_to(ly, (sub, sub))

    hoff_x, hoff_y = gy_hash(F32(tx), F32(ty), F32(1201.0))
    hmir_x, hmir_y = gy_hash(F32(tx), F32(ty), F32(1301.0))
    htone_x, htone_y = gy_hash(F32(tx), F32(ty), F32(1409.0))
    mirror_x = -1.0 if float(hmir_x) > 0.5 else 1.0
    mirror_y = -1.0 if float(hmir_y) > 0.5 else 1.0
    Xw = (lx - F32(0.5 * T)) * F32(mirror_x) + (F32(hoff_x) - F32(0.5)) * F32(9.5)
    Zw = (ly - F32(0.5 * T)) * F32(mirror_y) + (F32(hoff_y) - F32(0.5)) * F32(9.5)

    # 烘焙时没有屏幕足迹；2× 超采样后在 256 px/砖 上取面积平均。
    footprint = F32(1.0 / sub)
    grainFade = F32(1.0) - smoothstep(0.025, 0.070, footprint)

    # —— 石基质：暖灰底，低对比云斑 ——
    cloud = fbm4(Xw * F32(0.78) + F32(13.1), Zw * F32(0.78) + F32(6.7), F32(301.0))
    cloud2 = fbm4(Xw * F32(2.45) + F32(4.2), Zw * F32(2.45) + F32(9.8), F32(517.0))
    cloud3 = fbm3(Xw * F32(6.6) + F32(3.3), Zw * F32(6.6) + F32(2.1), F32(541.0))
    grain = gy_noise(Xw * F32(64.0) + F32(1.3), Zw * F32(64.0) + F32(5.8), F32(811.0))
    grain2 = gy_noise(Xw * F32(117.0) + F32(8.3), Zw * F32(117.0) + F32(2.8), F32(829.0))
    mottling = F32(1.0) + F32(0.118) * cloud + F32(0.052) * cloud2 + F32(0.028) * cloud3 * grainFade
    mottling = mottling + (F32(0.042) * grain + F32(0.020) * grain2) * grainFade
    albedo = np.stack(
        (F32(180.0 / 255.0) * mottling, F32(175.0 / 255.0) * mottling, F32(165.0 / 255.0) * mottling),
        axis=-1,
    ).astype(F32)
    tint_field = fbm3(Xw * F32(1.15) + F32(2.9), Zw * F32(1.15) + F32(5.4), F32(967.0))
    albedo[..., 0] = albedo[..., 0] * (F32(1.0) + F32(0.018) * tint_field)
    albedo[..., 2] = albedo[..., 2] * (F32(1.0) - F32(0.025) * tint_field)

    # —— 主脉 ——
    warp_x = fbm4(Xw * F32(0.52) + F32(8.3), Zw * F32(0.52) + F32(1.7), F32(41.0))
    warp_z = fbm4(Xw * F32(0.52) + F32(2.1), Zw * F32(0.52) + F32(9.4), F32(97.0))
    U = Xw + F32(0.28) * warp_x + F32(0.10) * warp_z
    V = Zw + F32(0.29) * warp_z - F32(0.06) * warp_x
    a = F32(0.84) * U + F32(0.54) * V
    b = F32(-0.54) * U + F32(0.84) * V
    turb = fbm4(a * F32(0.98) + F32(7.0), b * F32(1.10) + F32(3.0), F32(173.0))
    turb_fine = fbm3(a * F32(2.7) + F32(1.0), b * F32(1.9) + F32(4.0), F32(211.0))
    phase1 = F32(2.08) * a + F32(0.86) * turb + F32(0.25) * turb_fine
    s1 = np.abs(np.sin(F32(3.14159265) * phase1))
    swell = fbm3(a * F32(0.46) + F32(5.1), b * F32(0.78) + F32(1.2), F32(223.0))
    width1 = F32(0.030) + F32(0.076) * smoothstep(-0.12, 0.32, swell)
    wax = fbm3(a * F32(0.62) + F32(3.6), b * F32(1.04) + F32(8.4), F32(271.0))
    amp1 = F32(0.34) + F32(0.66) * smoothstep(-0.24, 0.30, wax)
    q1 = s1 / width1
    halo1 = np.exp(-q1 * q1 / F32(12.96))
    core1 = np.exp(-q1 * q1)
    nucleus1 = np.exp(-q1 * q1 / F32(0.1156))
    echo_d = (s1 - F32(0.072)) / (width1 * F32(0.29))
    echo1 = np.exp(-echo_d * echo_d)
    vein_tex = F32(1.0) + (F32(0.10) * grain + F32(0.05) * grain2) * grainFade
    vein_a = np.clip(
        amp1 * (F32(0.085) * halo1 + F32(0.175) * core1 + F32(0.100) * nucleus1 + F32(0.040) * echo1),
        F32(0.0), F32(0.42),
    )
    vein_a = np.clip(vein_a * vein_tex, F32(0.0), F32(0.50))
    vein_rgb = np.array([112.0 / 255.0, 106.0 / 255.0, 96.0 / 255.0], dtype=F32)
    albedo = albedo + (vein_rgb - albedo) * vein_a[..., None]

    # —— 次脉 ——
    c = F32(-0.42) * U + F32(0.91) * V
    d2 = F32(0.91) * U + F32(0.42) * V
    turb2 = fbm4(c * F32(1.22) + F32(2.2), d2 * F32(1.22) + F32(6.1), F32(389.0))
    phase2 = F32(1.94) * c + F32(0.82) * turb2
    s2 = np.abs(np.sin(F32(3.14159265) * phase2))
    wax2 = fbm3(c * F32(0.72) + F32(1.4), d2 * F32(0.95) + F32(8.2), F32(449.0))
    amp2 = F32(0.24) + F32(0.76) * smoothstep(-0.12, 0.36, wax2)
    swell2 = fbm3(c * F32(0.55) + F32(6.8), d2 * F32(0.52) + F32(3.3), F32(457.0))
    width2 = F32(0.017) + F32(0.036) * smoothstep(-0.10, 0.32, swell2)
    q2 = s2 / width2
    core2 = np.exp(-q2 * q2)
    halo2 = np.exp(-q2 * q2 / F32(10.24))
    vein_b = np.clip(amp2 * (F32(0.042) * halo2 + F32(0.105) * core2), F32(0.0), F32(0.16))
    vein2_rgb = np.array([128.0 / 255.0, 128.0 / 255.0, 123.0 / 255.0], dtype=F32)
    albedo = albedo + (vein2_rgb - albedo) * vein_b[..., None]

    # —— 浅色方解石细丝 ——
    wisp_d = (s1 - F32(0.105)) / (width1 * F32(0.18))
    bright_wisp = np.clip(amp1 * np.exp(-wisp_d * wisp_d) * F32(0.090), F32(0.0), F32(0.070))
    wisp_rgb = np.array([218.0 / 255.0, 212.0 / 255.0, 198.0 / 255.0], dtype=F32)
    albedo = albedo + (wisp_rgb - albedo) * bright_wisp[..., None]

    # —— 每块砖的采石/烧成差异 ——
    tile_gain = F32(0.975) + F32(0.050) * htone_x
    tile_warmth = htone_y - F32(0.5)
    albedo = albedo * tile_gain
    albedo[..., 0] = albedo[..., 0] * (F32(1.0) + F32(0.024) * tile_warmth)
    albedo[..., 2] = albedo[..., 2] * (F32(1.0) - F32(0.032) * tile_warmth)

    # —— 磨圆砖棱 ——
    edge_x = np.minimum(lx, F32(T) - lx)
    edge_y = np.minimum(ly, F32(T) - ly)
    edge = np.minimum(edge_x, edge_y)
    albedo = albedo * (F32(1.0) - F32(0.035) * np.exp(-edge / F32(0.008)))[..., None]

    # —— 4 mm 凹缝（在超采样分辨率上算覆盖率，再面积平均）——
    fw = F32(1.0 / sub)
    dist_x = np.minimum(lx, F32(T) - lx)
    dist_y = np.minimum(ly, F32(T) - ly)
    cov_x = np.clip((F32(0.002) + F32(0.5) * fw - dist_x) / fw, F32(0.0), F32(1.0))
    cov_y = np.clip((F32(0.002) + F32(0.5) * fw - dist_y) / fw, F32(0.0), F32(1.0))
    joint = cov_x + cov_y - cov_x * cov_y
    joint = joint * (F32(1.0) - F32(0.32) * smoothstep(0.008, 0.024, footprint))
    joint_rgb = np.array([132.0 / 255.0, 125.0 / 255.0, 115.0 / 255.0], dtype=F32)
    albedo = albedo + (joint_rgb - albedo) * joint[..., None]

    albedo = np.clip(albedo, F32(0.0), F32(1.0))
    # 2×2 超采样平均，得到最终 256² 石砖
    return albedo.reshape(TILE_PX, SUPERSAMPLE, TILE_PX, SUPERSAMPLE, 3).mean(axis=(1, 3), dtype=F32)


def main():
    out = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else DEFAULT_OUT
    size = GRID * TILE_PX
    atlas = np.empty((size, size, 3), dtype=np.float32)
    cumulative = 0.0
    for ty in range(GRID):
        for tx in range(GRID):
            tile = tile_albedo(tx, ty)
            # TextureLoader 默认 flipY：PNG 顶部对应世界坐标 z 的高端，所以 ty=0 放在图像底部。
            row0 = size - (ty + 1) * TILE_PX
            col0 = tx * TILE_PX
            atlas[row0:row0 + TILE_PX, col0:col0 + TILE_PX] = tile
            cumulative += float(tile.mean())
    rgb = np.clip(np.rint(atlas * F32(255.0)), 0, 255).astype(np.uint8)
    out.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgb, mode="RGB").save(out, format="PNG", optimize=True)
    mean_rgb = rgb.reshape(-1, 3).mean(axis=0)
    print(f"baked {out} ({size}x{size}, {GRID}x{GRID} tiles, {SUPERSAMPLE}x{SUPERSAMPLE} supersampled)")
    print("mean RGB:", ", ".join(f"{x:.2f}" for x in mean_rgb), f"(tile mean avg {cumulative / (GRID * GRID):.4f})")
    print("bytes:", out.stat().st_size)


if __name__ == "__main__":
    main()
