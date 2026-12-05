# Báo cáo nghiệm thu phân tích vùng đệm AIRHCM

## Quy trình và phương pháp

```mermaid
flowchart LR
 A[Tọa độ, bán kính, chất và thời gian] --> B[Chuyển WGS84 sang EPSG:32648]
 B --> C[Đệm đa giác 128 cạnh và giao cắt]
 C --> D[Chuẩn hóa và phân bổ phần chồng lấn]
 D --> E[Diện tích, dữ liệu và trung bình trọng số]
 E --> F[Bản đồ, bảng, biểu đồ, CSV, GeoJSON, PDF]
```

`POST /api/ban-do/vung-dem` nhận `kinh_do`, `vi_do`, `ban_kinh_m`, `thong_so`, `nam`, `thang`, `loai_du_lieu`. API trả về hình học đệm và giao cắt, diện tích m², giá trị từng khu vực, thống kê, chuỗi lịch sử, dự báo, chuỗi tháng 2025 và giới hạn. Bán kính hợp lệ 100–30.000 m; diện tích giao cắt phải lớn hơn 0,01 m². Đệm được xấp xỉ bằng 128 cạnh và phép chiếu UTM 48N.

Trong PostGIS, hình học được sao chép xử lý qua `ST_MakeValid`, `ST_Transform`, `ST_Buffer` và `ST_Intersection`; chế độ file dùng bản sao chuẩn hóa bằng `polygon-clipping` và `proj4`. Các phần giao cắt được sắp theo mã quận/huyện; nếu có chồng lấn, phần chung được tính cho mã đứng trước. Không thay đổi dữ liệu gốc. Trung bình vùng = tổng (giá trị × diện tích giao cắt hợp lệ) / tổng diện tích giao cắt hợp lệ. Số 0 và giá trị âm được giữ; giá trị thiếu không tính. Trung bình thành phố là trung bình không trọng số 24 quận/huyện khi đủ dữ liệu. Ô lưới không phải quan trắc độc lập. Nguồn vệ tinh không được diễn giải là nồng độ khí mặt đất hay vùng phát tán.

## Kiểm tra hình học và kết quả

PostGIS báo 24/24 ranh giới hợp lệ, đều có kiểu MultiPolygon; không có cặp nào chồng lấn lớn hơn 0,01 m². Các kiểm tra hình học tổng hợp cho kết quả: hai hình vuông diện tích 100 m² chồng nhau 50 m² được phân thành 100 và 50 m²; hai hình tiếp xúc cạnh có diện tích giao bằng 0; polygon có lỗ cho diện tích 96 m²; polygon hình nơ tự cắt được chuẩn hóa thành hai phần có tổng 50 m². Kiểm tra độc lập hàm trọng số với diện tích 10, 5 và 15 m² cùng giá trị 0, −6 và thiếu cho kết quả −2; khi toàn bộ thiếu, kết quả là null.

Mẫu tọa độ 106,7°E, 10,78°N, bán kính 3 km, PM2.5 năm 2025: 8 quận/huyện, 6 ô lưới, diện tích giao 28,262980 km², trung bình trọng số 26,671975 µg/m³. Đây là giá trị ước tính theo đơn vị quận/huyện, không phải phép đo tại tâm.

Trước sửa, 36 phép đối chiếu file/PostGIS có chênh lệch diện tích lớn nhất 0,000713 m². Sau chuẩn hóa/phân bổ và chuyển đổi hình học, cùng 36 trường hợp cho chênh lệch lớn nhất 0,29535 m² và chênh lệch giá trị trung bình lớn nhất 0,000000187 đơn vị. Mức chênh lệch xuất phát từ biến đổi hình học số; không phải kiểm định độc lập độ chính xác nguồn dữ liệu.

## Kiểm thử thực tế

| Phạm vi | Kết quả |
|---|---|
| 36 tổ hợp sáu chất, nhiều bán kính và vị trí, gồm vùng ngoài phạm vi; so sánh file/PostGIS và bất biến diện tích | PASS 36/36 |
| 16 năm 2020–2035, gồm bán kính 100 m và 30 km | PASS 16/16 |
| Hình học tổng hợp: chồng lấn, tiếp xúc cạnh, lỗ, tự cắt | PASS 4/4 |
| Hàm trọng số với dữ liệu thiếu, 0 và âm | PASS 2/2 |
| Chrome máy tính, tablet, điện thoại: mở, phân tích, bảng | PASS 3/3 |
| Kéo marker, thay đổi bán kính nhanh, chuyển dự báo, đóng và ngắt công cụ đo | PASS 5 nhóm |
| Chuyển ba lựa chọn nền, toàn màn hình và trở lại 2D sau mở 3D | PASS 1 nhóm |
| PDF Chrome 2 trang, kiểm tra nội dung và xem ảnh từng trang | PASS 1/1 |
| Bán kính nhỏ hơn giới hạn, dữ liệu dự báo 2035, xuất CSV và hai GeoJSON | PASS ở đợt kiểm tra trước |
| Kiểm thử tiếp xúc đúng một điểm, điều kiện mất dữ liệu qua API thực, race giả lập và stress test | NOT RUN |
| Chuyển 2D/3D nhiều lần, mọi kiểu nền và in với toàn bộ 24 khu vực | NOT RUN |

Tổng đếm nhóm/tình huống có số liệu ở đợt này: **PASS 68, FAIL 0, BLOCKED 0, NOT RUN 2 nhóm**. Các nhóm NOT RUN không được tính là thành công. Dung sai diện tích được công bố ở API; kiểm tra bất biến trung bình nằm trong khoảng nhỏ nhất–lớn nhất ở 36 trường hợp đối chiếu. Chưa đánh giá sai số hình học của nguồn nghiên cứu so với ranh giới hành chính ngoài dự án.

Ảnh: [máy tính](screenshots/nghiem_thu_vung_dem_may_tinh.png), [tablet](screenshots/nghiem_thu_vung_dem_may_tinh_bang.png), [điện thoại](screenshots/nghiem_thu_vung_dem_dien_thoai.png), [PDF trang 1](screenshots/vung_dem_pdf_trang_1.png), [PDF trang 2](screenshots/vung_dem_pdf_trang_2.png); [PDF thực tế](test-results/bao_cao_vung_dem.pdf). Ảnh/PDF là tệp LOCAL.

## Các tệp đã sửa

`server/routes/vung-dem.js`, `server/kho/vung-dem-hinh-hoc.js`, `server/kho/kho-postgis.js`, `server/index.js`, `public/js/vung-dem.js`, `public/css/vung-dem.css`, `public/js/ban-do.js`, `public/ban-do.html`, `package.json`, `package-lock.json` và báo cáo này.

## Hạn chế

Quy tắc phân bổ chồng lấn theo mã là quy ước kỹ thuật để tránh đếm trùng, không phải kết luận pháp lý về ranh giới; kết quả nên được kiểm tra nếu nguồn ranh giới thay đổi. Chuỗi dự báo sau 2026 là ngoại suy dài hạn chưa được kiểm định tại chân trời tương ứng. Các phép so sánh hai thời điểm không chứng minh xu hướng có ý nghĩa thống kê. Còn các nhóm NOT RUN ở trên trước khi tuyên bố nghiệm thu toàn diện.
