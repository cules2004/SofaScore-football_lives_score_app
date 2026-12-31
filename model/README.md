# Mô hình dự đoán trận đấu

Cho mỗi trận của 5 giải hàng đầu châu Âu, mô hình đưa ra phần trăm đội nhà thắng, hòa, đội khách thắng, số bàn dự kiến, các tỉ số dễ xảy ra nhất và cách tính ra những con số đó.

## Cách hoạt động

Mỗi đội có hai chỉ số so với mức trung bình của giải (bằng 1): sức tấn công và phòng ngự.

1. **Trước trận:** số bàn dự kiến = trung bình của giải × sức tấn công × phòng ngự của đối thủ.
2. **Ra phần trăm:** công thức Poisson đổi số bàn dự kiến thành xác suất của từng tỉ số, cộng lại thành thắng, hòa, thua.
3. **Sau trận:** ghi nhiều hơn dự kiến thì sức tấn công tăng và phòng ngự của đối thủ xấu đi, khoảng 1,7% cho mỗi bàn chênh lệch.

Đội mới lên hạng bắt đầu ở mức tấn công thấp hơn trung bình 20% và thủng lưới nhiều hơn 20%.

## Kết quả

Chấm một lần trên 2.001 trận mà mô hình không được dùng để học hay chỉnh: cả mùa 2025/26 và mùa 2026/27 đến ngày 20/9/2026.

| Mô hình | Đoán đúng | RPS (thấp hơn là tốt hơn) |
|---|---|---|
| Luôn đoán đội nhà | 43,9% | 0,2296 |
| Chỉ dùng điểm Elo | 51,5% | 0,2025 |
| **Poisson (đang dùng)** | **51,9%** | **0,2021** |
| CatBoost đủ mọi yếu tố | 51,7% | 0,2021 |
| Trung bình Poisson và CatBoost | 52,0% | 0,2018 |

- Poisson hơn hẳn cách luôn đoán đội nhà. Chênh lệch giữa bốn mô hình còn lại trên 2.001 trận này nằm trong sai số.
- Trên 16.180 trận của 9 mùa trước đó, Poisson đúng 53,3%, và hơn Elo một khoảng nhỏ nhưng vượt sai số.
- Mô hình không đoán kém đi rõ rệt khi còn ít thông tin: 5 trận đầu mùa đúng 52,9%, từ trận thứ 6 đúng 53,3%. Trận có đội mới lên hạng đúng 54,5%.
- Chấm theo cách của [một nghiên cứu năm 2026 trên cùng 5 giải](https://arxiv.org/abs/2612.16804), Poisson có điểm Brier trung bình 0,594, nghiên cứu đó có 0,595 (thấp hơn là tốt hơn, so sánh gần đúng, xem `published.py`).
- Chọn Poisson từ trước khi chấm: CatBoost và bản kết hợp không hơn Poisson quá sai số trên mùa 2023/24 và 2024/25, còn Poisson thì giải thích và tính tay được.
- Một bản chạy thử trước đó đã xem qua mùa 2025/26 một lần. Bằng chứng mạnh nhất sẽ là các dự đoán được lưu trước giờ đá ở mùa 2026/27.

## Chia dữ liệu

| Mùa | Dùng để |
|---|---|
| 2010/11 đến 2015/16 | Khởi động, cho chỉ số các đội ổn định |
| 2016/17 đến 2022/23 | Chọn các con số của mô hình |
| 2023/24 và 2024/25 | So sánh và chọn mô hình |
| 2025/26 và đầu 2026/27 | Bài thi, chỉ chấm sau khi đã chốt |

Mô hình luôn dự đoán hết các trận trong ngày rồi mới được biết tỉ số của ngày đó. `tests/test_walk.py` kiểm tra điều này.

## Chạy

Chạy ở thư mục gốc của repo, cần Python 3.9 trở lên.

```bash
npm run predict                                    # dự đoán các trận trong 7 ngày tới, lấy từ database đã đồng bộ
python -m unittest discover -s model/tests -t .    # kiểm thử
python -m model.tune                               # chọn lại các con số của mô hình, khoảng 1 phút
python -m model.published                          # so với một nghiên cứu đã công bố trên cùng 5 giải
python -m model.build_data                         # tải lại dữ liệu các mùa cũ

pip install -r model/requirements.txt              # chỉ hai lệnh dưới đây cần thư viện
python -m model.experiments                        # thêm từng yếu tố, và so với CatBoost
python -m model.evaluate                           # chấm bài thi
```

## Các file

| File | Việc |
|---|---|
| `poisson.py` | Mô hình đang dùng |
| `baselines.py` | Hai mốc so sánh: luôn đoán đội nhà, chỉ dùng Elo |
| `walk.py` | Đi qua lịch sử theo ngày: dự đoán trước, biết kết quả sau |
| `metrics.py` | Các thước đo: tỉ lệ đúng, RPS, Brier, độ tin cậy của xác suất |
| `tune.py` | Chọn các con số của mô hình |
| `features.py`, `experiments.py` | Thử thêm yếu tố và CatBoost |
| `evaluate.py` | Chấm bài thi |
| `published.py` | So với một nghiên cứu đã công bố trên cùng 5 giải |
| `predict.py` | Dự đoán mùa đang đá, được `services/predictionService.js` gọi |
| `data.py`, `build_data.py` | Đọc và tải dữ liệu |
| `results/` | Kết quả của các lệnh trên, `test_predictions.csv` có từng dự đoán của bài thi |

## Dữ liệu

`data/matches.csv` có 25.717 trận đã đá từ mùa 2010/11, lấy từ [openfootball/football.json](https://github.com/openfootball/football.json) (tác giả cho dùng tự do). Bundesliga và Premier League có từ 2010/11, La Liga từ 2012/13, Serie A từ 2013/14, Ligue 1 từ 2014/15. Trận bị xử thắng thua ngoài sân, hủy hoặc hoãn đã được bỏ đi.

Dữ liệu chỉ có tỉ số các trận trong giải. Mô hình không biết đội hình, chấn thương, thẻ phạt, chuyển nhượng hay lịch cúp châu Âu.

## Nguồn tham khảo

| Phần của mô hình | Nguồn |
|---|---|
| Chỉ số tấn công, phòng ngự và công thức Poisson | M. J. Maher (1982), [Modelling association football scores](https://doi.org/10.1111/j.1467-9574.1982.tb00782.x), Statistica Neerlandica 36(3), 109–118 |
| Cập nhật chỉ số sau từng trận bằng một bước gradient descent | J. Lasek, M. Gagolewski (2021), [Interpretable sports team rating models based on the gradient descent algorithm](https://doi.org/10.1016/j.ijforecast.2020.11.008), International Journal of Forecasting 37(3), 1061–1071 |
| Hiệu chỉnh các tỉ số thấp | R. Michels, M. Ötting, D. Karlis (2024), [Extending the Dixon and Coles model: an application to women's football data](https://doi.org/10.1093/jrsssc/qlae050), Journal of the Royal Statistical Society Series C ([bản đọc miễn phí](https://arxiv.org/abs/2307.02139)) |
| Thước đo RPS | A. C. Constantinou, N. E. Fenton (2012), [Solving the problem of inadequate scoring rules for assessing probabilistic football forecast models](https://doi.org/10.1515/1559-0410.1418), Journal of Quantitative Analysis in Sports 8(1) |
| CatBoost, mô hình đem ra so sánh | L. Prokhorenkova và cộng sự (2018), [CatBoost: unbiased boosting with categorical features](https://arxiv.org/abs/1706.09516), NeurIPS |
| Kết quả đã công bố để so sánh | S. B. U. D. Tahir và cộng sự (2026), [Does recent match performance improve Bayesian football forecasts beyond Elo ratings?](https://arxiv.org/abs/2612.16804) |
