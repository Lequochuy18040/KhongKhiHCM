# AIRHCM — Báo cáo nghiệm thu dự báo

Ngày kiểm tra: 05/12/2026. Kiểm tra trên LOCAL, không commit, push hoặc deploy. Server chính: http://localhost:3000/.

## Kết luận

**Có thể chuẩn bị bản thử nghiệm Render ở chế độ file; chưa đủ cơ sở tuyên bố nghiệm thu toàn bộ hệ thống hoặc độ tin cậy nghiên cứu tuyệt đối.** Bộ dự báo, API, giao diện và khởi động Linux chế độ file đã qua các kiểm tra dưới đây. Còn hạn chế về kiểm định dự báo dài hạn, nguồn tile bên ngoài, phạm vi tương tác đã kiểm thử và sai khác ranh giới thành phố giữa file GAUL và PostGIS được phát hiện trước đợt QA này.

## Kết quả và số lượng kiểm thử

| Hạng mục | Kết quả | Bằng chứng / phạm vi |
|---|---|---|
| Dữ liệu | PASS | 10.368 bản ghi lịch sử; 144 chuỗi; 8.640 dự báo tháng; đủ tổ hợp 6 thông số × 24 khu vực × 5 năm × 12 tháng; không trùng, thiếu, giá trị âm hoặc không hữu hạn. SHA-256 dữ liệu gốc khớp metadata. |
| Giá trị bất thường | PASS có giới hạn | Không có dự báo nào lớn hơn 2 lần cực đại lịch sử hoặc nhỏ hơn một nửa cực tiểu lịch sử của chính chuỗi; đây là phép sàng lọc, không chứng minh tính hợp lý khoa học. |
| Chỉ số | PASS có giới hạn | Kiểm thử độc lập một ví dụ số học cho MAE, RMSE, MASE mùa vụ, R² và Bias; đối chiếu tính nhất quán RMSE/MAE, số điểm và mô hình được chọn trên cả 144 chuỗi. Chưa tái tính toàn bộ dự đoán kiểm định từ đầu. R² không xác định khi chỉ có một điểm hoặc phương sai thực tế bằng 0. Bias được tính là dự báo trừ thực tế. |
| Rò rỉ | PASS có giới hạn | Kiểm tra mã chia theo thời gian; thay đổi dữ liệu sau điểm gốc không làm thay đổi dự báo 3 bước của Random Forest và XGBoost tại điểm gốc thử nghiệm. Lag 1/3/6/12 chỉ lấy lịch sử trước thời điểm dự báo; không có đặc trưng rolling. Ensemble là trung bình ba mô hình cùng điểm gốc. Đây không phải bằng chứng hình thức cho mọi cấu hình. |
| API, tổng hợp, CSV | PASS | 424 kịch bản: 390 tổ hợp 6 thông số × 5 năm × 13 kỳ toàn thành phố; 24 quận/huyện; 6 so sánh file/PostGIS; 4 tổ hợp CSV. Mỗi kịch bản toàn thành phố đối chiếu trực tiếp với dữ liệu 24 khu vực; CSV đối chiếu cả giá trị và mô hình. |
| Giao diện | PASS có giới hạn | 80 kiểm tra trình duyệt gồm 6 chất, 25 lựa chọn khu vực, 5 năm, 13 kỳ, 4 chân trời, số đối tượng bản đồ, top 5, đối chiếu dashboard/biểu đồ và cùng thang màu hai bản đồ; desktop 1440, tablet 768, mobile 390 px không tràn ngang. Không khẳng định đã kiểm thử mọi tổ hợp tương tác hoặc thiết bị. |
| Các trang và trợ lý | PASS có giới hạn | Đã gửi câu hỏi trợ lý và nhận phản hồi trên 9 trang HTML, gồm cả workspace 3D; kiểm tra thêm một câu hỏi dự báo có giá trị khớp API. Các trang trả HTTP 200. Chưa thực hiện mọi thao tác quản trị hoặc mọi câu hỏi có thể có. |
| Hồi quy bản đồ | PASS có giới hạn | 4 bài kiểm thử 2D về bộ lọc, đo, timeline và phân tích vùng đạt; kiểm thử workspace 3D/sa bàn không báo lỗi JS hoặc API. |
| Nền bản đồ | PASS có dự phòng | OSM Deutschland dự phòng, Esri vệ tinh và nền xám tải được thực tế; 3D nhận 26 tile Esri thành công. Máy kiểm thử không phân giải được tên miền OSM chính. Khả năng truy cập từ Render và từ mạng người dùng chưa được bảo đảm. |
| Cài đặt và Linux | PASS có giới hạn | `npm ci --omit=dev` thực tế thành công ở thư mục riêng; `npm start` chế độ file trả API 200. Ubuntu WSL chạy Node Linux v26.14.0, `npm ci --omit=dev` và API file cho 24 khu vực/60 tháng thành công. Chưa kiểm thử hạ tầng Render thực tế hoặc mọi phiên bản Node. |
| Bảo vệ chế độ file | PASS có giới hạn | API chỉnh sửa/nhập/đăng nhập bị khóa ở chế độ file theo kiểm tra cục bộ trước đó. PostgreSQL LOCAL còn tài khoản mật khẩu mặc định; không được dùng cấu hình đó trong môi trường công khai. |
| Bí mật và file loại trừ | PASS có giới hạn | `.gitignore` loại `.env*` trừ ví dụ, `.venv-forecast`, `node_modules`, backup, ảnh và file tạm. Thư mục gốc không có metadata Git, nên cần xem lại chính xác staging trước khi đưa lên GitHub; chưa thể bảo đảm trạng thái staging tương lai. |

## Phương pháp và giới hạn dự báo

- Lịch sử: 2020–2025; mô hình cuối huấn luyện đến tháng 12/2025. Dự báo: 2026–2030. Năm 2026 có cùng độ dài 12 tháng với kỳ kiểm thử; 2027–2030 là ngoại suy chưa được kiểm định ở chân trời tương ứng.
- Các điểm gốc xác thực: cuối 2023 và tháng 3, 6, 9/2024; không dùng tháng sau 2024 khi lựa chọn. Chọn theo MAE trung bình, trọng số bằng nhau cho các chân trời 1, 3, 6, 12 tháng. Chân trời 12 tháng chỉ có một điểm gốc xác thực.
- Năm 2025 không tham gia lựa chọn mô hình giai đoạn 2 nhưng đã được xem ở giai đoạn 1, nên không còn là tập kiểm thử hoàn toàn chưa được biết. Không có khoảng dự báo 80%/95% được công bố vì chưa kiểm định độ bao phủ.
- Trung bình năm của quận/huyện: trung bình số học 12 dự báo tháng; thiếu tháng thì không công bố giá trị năm. Toàn TP.HCM: trung bình số học **không trọng số** của 24 quận/huyện; không theo diện tích hay dân số. Thiếu khu vực thì không công bố giá trị tổng hợp. CSV toàn thành phố xuất các dòng tháng của 24 khu vực, không giả làm một phép đo thành phố.
- Tám chuỗi lặp lại theo năm đều chọn Seasonal Naive: mô hình lặp lại chu kỳ 12 tháng cuối. Đây là tính chất thuật toán, không phải xác nhận không khí sẽ lặp lại như vậy.
- Sàng lọc xu hướng trung bình năm 2030 so với 2026 tìm được hai chuỗi thay đổi trên 50%: NO₂ Quận Bình Tân tăng khoảng 70,33% và PM2.5 Quận 7 tăng khoảng 52,18%. Đây là ngoại suy của mô hình, cần được xem xét thận trọng; không điều chỉnh thủ công các giá trị này.
- Sai số kiểm thử 2025 được lưu ở `data/du_bao/chi_so_mo_hinh.json`; so sánh từng chuỗi trong `data/du_bao/so_sanh_mo_hinh.json`. Có 87/144 chuỗi MASE > 1. MASE > 1 là cảnh báo sai số so với sai khác mùa vụ trung bình của tập huấn luyện; không đồng nghĩa một mình nó với kết luận thống kê về độ tin cậy.
- Giá trị cột khí vệ tinh không phải AQI hay nồng độ mặt đất. Không thay dữ liệu nghiên cứu gốc hoặc khôi phục module 3D cũ.

## Lỗi đã sửa trong QA

1. Bổ sung lựa chọn toàn TP.HCM; trước đó API âm thầm dùng quận đầu tiên. Dashboard, biểu đồ và CSV nay dùng định nghĩa tổng hợp ở trên; phần đánh giá yêu cầu chọn một quận/huyện vì không có mô hình tổng hợp riêng.
2. Thêm kiểm soát phản hồi cũ khi thay bộ lọc nhanh.
3. Hai bản đồ so sánh hiển thị đúng tháng/năm khi chọn một tháng, thay vì chỉ ghi năm. Cả hai dùng cùng đối tượng thang màu.
4. Bổ sung giải thích dữ liệu đầu vào, điểm gốc, phạm vi dự báo và giới hạn kiểm định trên giao diện.

## File thay đổi cho đợt QA này

- `server/routes/du-bao.js`: tổng hợp toàn thành phố, chuỗi thời gian và CSV theo khu vực/kỳ.
- `public/du-bao.html`, `public/js/du-bao.js`: lựa chọn toàn thành phố, nội dung khoa học, nhãn kỳ và đồng bộ phản hồi.
- `tests/du_bao_kiem_thu_du_lieu.py`, `tests/du_bao_kiem_thu_api.cjs`, `tests/du_bao_kiem_thu_giao_dien.cjs`, `tests/du_bao_kiem_thu_linux.sh`: kiểm tra dữ liệu, API, trình duyệt và Linux.
- `.gitignore`: cho phép lưu báo cáo nghiệm thu này; các thư mục nhạy cảm và bản sao lưu vẫn bị loại trừ.
- `AIRHCM_BAO_CAO_DU_BAO_CUOI.md`: báo cáo này.

Các file chuẩn bị triển khai trước đó vẫn cần được rà soát cùng nhau: `render.yaml`, `requirements.txt`, `data/du_bao/*.json`, `data/tu_van.json`, các script huấn luyện, API và giao diện dự báo, workspace 3D mới, các chỉnh sửa tích hợp trong `server/index.js`, `server/routes/airbot.js`, `public/js/common.js`, cùng các sửa lỗi 2D và bảo mật trước đó. Không thêm `.env`, `node_modules`, `.venv-forecast`, `.local-backups`, ảnh chụp hoặc kết quả kiểm thử tạm vào GitHub.

Đối chiếu bản checkout LOCAL của commit `f98e57fd5d905280e591b88422913eacc651ba5e`, các file tracked còn khác gồm: `.gitignore`, `data/lop_du_lieu.json`, `database/seed.js`, `public/ban-do.html`, `public/so-sanh.html`, `public/css/ban-do.css`, `public/css/so-sanh.css`, `public/js/ban-do.js`, `public/js/common.js`, `public/js/so-sanh.js`, `server/index.js`, `server/kho/kho-file.js`, `server/routes/airbot.js`, `server/xac-thuc.js`, `tests/giao-dien.spec.js`, `tests/webgis-upgrade.spec.js`.

Các file mới chính: `render.yaml`, `requirements.txt`, `AIRHCM_BAO_CAO_DU_BAO_CUOI.md`, `data/tu_van.json`, `data/du_bao/{ket_qua_du_bao,chi_so_mo_hinh,lua_chon_mo_hinh,thong_tin_du_bao,so_sanh_mo_hinh}.json`, `public/{du-bao,air-workspace}.html`, `public/css/{du-bao,air-workspace}.css`, `public/js/{du-bao,air-workspace}.js`, `server/routes/du-bao.js`, `scripts/{huan_luyen_du_bao,danh_gia_du_bao_v2,tao_du_bao_v2,bao_cao_du_bao_v2}.py` và các file kiểm thử `tests/du_bao_kiem_thu_*` cùng kiểm thử 2D/3D LOCAL đã bổ sung.

Các file cũ đã xóa theo yêu cầu trước đó: `public/css/ban-do-3d.css`, `public/js/{air-cube,airmap-3d,airmap-cross-section,spatial-inspector}.js` và các kiểm thử `tests/air3d-{cinematic,layers,lens,morph,section,twin}-check.cjs`. Danh sách này là so sánh nội dung với checkout LOCAL, không phải `git status` của workspace gốc.

## Ảnh giao diện thực tế

- [Desktop](screenshots/du_bao_kiem_thu_cuoi_may_tinh.png)
- [Tablet](screenshots/du_bao_kiem_thu_cuoi_may_tinh_bang.png)
- [Mobile](screenshots/du_bao_kiem_thu_cuoi_dien_thoai.png)

Ảnh được lưu LOCAL trong `screenshots/`, thư mục này đang được Git bỏ qua.
