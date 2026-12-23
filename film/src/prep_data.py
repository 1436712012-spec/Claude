"""准备地球镜头用的公开数据，写入 film/data/（可用环境变量 FILM_DATA 改位置）。用法 vpy prep_data.py
夜光：VIIRS DNB 月合成（AWS 开放数据 globalnightlight）；地貌：Natural Earth I 高清栅格；云：npm 包 three-globe 的示例云图。
需要 rasterio、curl、unzip、npm。下载约 400 MB，处理后约 600 MB。"""
import os, subprocess, tempfile, shutil, numpy as np
D = os.environ.get('FILM_DATA', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')); os.makedirs(D + '/ne', exist_ok=True); run = lambda *a, **k: subprocess.run(a, check=True, **k)
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_NUM_THREADS='4'); import rasterio; from rasterio.windows import from_bounds; from rasterio.enums import Resampling as R
NIGHT = 'https://globalnightlight.s3.amazonaws.com/composites/npp_202503_ops/DNB_npp_20250301-20250331_global_ecm-slcorr_v10_ops.avg_rade9.tif'; NE = 'https://naturalearth.s3.amazonaws.com/10m_raster/NE1_HR_LC_SR_W_DR.zip'; BOX = (60, -12, 160, 60)                                      # 东亚窗口：东经 60–160，南纬 12–北纬 60
if not os.path.exists(D + '/night_asia.npy'):
    d = rasterio.open('/vsicurl/' + NIGHT); np.save(D + '/night_asia.npy', np.clip(d.read(1, window=from_bounds(*BOX, d.transform), out_shape=(4320, 6000), resampling=R.average), 0, 2000).astype(np.float32))
    np.save(D + '/night_global.npy', np.clip(d.read(1, out_shape=(d.height // 8, d.width // 8), resampling=R.average), 0, 2000).astype(np.float32))
if not os.path.exists(D + '/ne/NE1_HR_LC_SR_W_DR.tif'): run('curl', '-fsSL', '-o', D + '/ne/ne.zip', NE); run('unzip', '-q', '-o', D + '/ne/ne.zip', '-d', D + '/ne'); os.remove(D + '/ne/ne.zip')
if not os.path.exists(D + '/land_asia.npy'): d = rasterio.open(D + '/ne/NE1_HR_LC_SR_W_DR.tif'); np.save(D + '/land_asia.npy', np.moveaxis(d.read([1, 2, 3], window=from_bounds(*BOX, d.transform), out_shape=(3, 4320, 6000), resampling=R.bilinear), 0, -1))
if not os.path.exists(D + '/clouds.png'):
    with tempfile.TemporaryDirectory() as t: run('npm', 'pack', 'three-globe', '--silent', cwd=t); z = next(f for f in os.listdir(t) if f.endswith('.tgz')); run('tar', 'xzf', z, cwd=t); shutil.copy(t + '/package/example/clouds/clouds.png', D + '/clouds.png')
print('就绪', sorted(os.listdir(D)))
