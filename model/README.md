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

## Mô phỏng mùa giải

Từ dự đoán từng trận suy ra khả năng vô địch, vào top 4 và xuống hạng (`simulate.py`):

1. Bắt đầu từ bảng điểm hiện tại, kể cả điểm bị trừ và trận bị xử thắng thua.
2. Với mỗi trận còn lại, quay số ra một tỉ số, theo đúng xác suất mà mô hình cho từng tỉ số của trận đó.
3. Cộng điểm rồi xếp hạng theo luật của giải.
4. Làm lại 10.000 lần. Đội vô địch 3.000 lần thì khả năng vô địch là 30%.

Vì sao không tính thẳng bằng công thức? Giải 20 đội đá được nửa mùa còn khoảng 190 trận, riêng thắng, hòa, thua đã có 3^190 cách kết thúc, không thể liệt kê hết. Chơi thử nhiều lần rồi đếm (phương pháp Monte Carlo) cho kết quả gần đúng. Với 10.000 lần, con số 50% có sai số do quay số khoảng 1 điểm phần trăm.

### Có đáng tin không?

`backtest_season.py` quay lại các mùa đã xong, mô phỏng từ lúc đá được 25%, 50% và 75% số vòng, rồi so với bảng xếp hạng cuối mùa. Điểm Brier: trung bình của (xác suất đã báo − chuyện xảy ra)², thấp hơn là tốt hơn.

| Cách mô phỏng | Chọn cách làm: 34 mùa giải, 2016/17 đến 2022/23 | Kiểm tra lại: 15 mùa giải, 2023/24 đến 2025/26 |
|---|---|---|
| Coi mọi đội mạnh như nhau, chỉ biết bảng điểm | 0,0475 | 0,0448 |
| Chỉ số đổi sau từng trận chơi thử | 0,0375 | 0,0378 |
| **Chỉ số giữ nguyên (đang dùng)** | **0,0371** | **0,0377** |

- Hai cách dùng chỉ số của mô hình gần như ngang nhau. Chọn cách giữ nguyên vì điểm tốt hơn chút ít ở nhóm mùa để chọn, và dễ giải thích hơn.
- Phần lớn lợi ích nằm ở đầu mùa, khi bảng điểm chưa nói được nhiều. Ở 15 mùa kiểm tra, đội được xếp đầu vô địch thật 11, 12 và 13 lần (sau 25%, 50%, 75% số vòng). Chỉ nhìn bảng điểm thì được 9, 12 và 13 lần.
- Các con số báo ra khá sát thực tế ở 15 mùa kiểm tra: nhóm báo khoảng 19% xảy ra 17%, nhóm khoảng 60% xảy ra 59%, nhóm khoảng 81% xảy ra 84%. Mỗi nhóm chỉ có 78 đến 180 lần, và các lần trong cùng một mùa liên quan tới nhau, nên chỉ xem là gần đúng.

Giới hạn: hai nhóm mùa không hoàn toàn mới, vì mùa 2016/17 đến 2022/23 từng dùng để chỉnh mô hình dự đoán trận, và 2023/24, 2024/25 từng dùng để chọn mô hình. Bảng xếp hạng cuối mùa được tính lại từ tỉ số và luật hiện nay, không có điểm bị trừ, và luôn lấy ba đội cuối cho giải 20 đội. Ligue 1 2019/20 bị bỏ vì dừng giữa chừng.

### Luật xếp hạng (`table.py`, tra ngày 31/12/2026)

| Giải | Bằng điểm thì so lần lượt | Xuống hạng | Nguồn |
|---|---|---|---|
| Premier League | hiệu số, bàn thắng, điểm đối đầu, bàn sân khách đối đầu | 3 đội cuối | [Premier League](https://www.premierleague.com/en/the-run-in/relegation-battle) |
| La Liga | điểm đối đầu, hiệu số đối đầu, hiệu số, bàn thắng | 3 đội cuối | [RFEF, mùa 2026/27](https://rfef.es/sites/default/files/2026-06/1._CNL_Primera_y_Segunda_Division.pdf) |
| Bundesliga | hiệu số, bàn thắng, tổng tỉ số đối đầu, bàn sân khách đối đầu | 2 đội cuối, hạng 16 đá play-off | [Kicker](https://www.kicker.de/was-passiert-wenn-zwei-bundesligisten-punkt-und-torgleich-sind-1216497/artikel), [Bundesliga](https://www.bundesliga.com/en/faq/what-are-the-rules-and-regulations-of-soccer/how-does-promotion-and-relegation-function-in-the-bundesliga-10645) |
| Serie A | điểm đối đầu, hiệu số đối đầu, hiệu số, bàn thắng | 3 đội cuối | [FIGC, mùa 2026/27](https://files.figc.it/version/c:ZmUzYzk0MzUtMzU0Zi00:YTk3YzZiZGEtYmExYi00/244%20-%20Deroga%20art.%2051%20NOIF%20-%20Determinazione%20classifica%20Campionato%20Serie%20A%20ss%202026%20-%202027.pdf) |
| Ligue 1 | hiệu số, điểm đối đầu, hiệu số đối đầu, bàn thắng | 2 đội cuối, hạng 16 đá play-off | [Ligue 1, bản mùa 2025/26](https://ligue1.com/fr/articles/l1_article_2830-), chưa tìm thấy bản 2026/27 |

Đơn giản hóa so với luật thật:
- So hết các tiêu chí trên mà vẫn bằng thì bốc thăm. Luật thật còn xét thẻ phạt, số trận thắng hoặc đá thêm một trận.
- Serie A có trận đá thêm khi hai đội bằng điểm ở ngôi đầu hoặc ở ranh giới xuống hạng. Trận đó được coi là 50/50.
- Đội đá play-off trụ hạng được để ở cột riêng, không đoán thắng thua, vì mô hình không có dữ liệu giải hạng hai.
- "Top 4" là bốn hạng đầu, không phải suất dự cúp châu Âu.

## Chạy

Chạy ở thư mục gốc của repo, cần Python 3.9 trở lên.

```bash
npm run predict                                    # dự đoán các trận trong 7 ngày tới, lấy từ database đã đồng bộ
python -m unittest discover -s model/tests -t .    # kiểm thử
python -m model.tune                               # chọn lại các con số của mô hình, khoảng 1 phút
python -m model.backtest_season                    # kiểm tra mô phỏng mùa giải trên các mùa đã xong, khoảng 1 phút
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
| `simulate.py` | Mô phỏng phần còn lại của mùa, được `services/simulationService.js` gọi |
| `table.py` | Luật xếp hạng và số suất xuống hạng của từng giải |
| `backtest_season.py` | Kiểm tra mô phỏng trên các mùa đã xong |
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
