const cron = require("node-cron");
const db = require("../configs/db.json");
const axios = require("axios");
const mysql = require("mysql");
const nodemailer = require("nodemailer");
require("dotenv").config();

const pool = mysql.createPool({
  timezone: "+7:00",
  connectionLimit: 10,
  host: "183.88.214.11",
  user: "thaiakitech",
  port: 3306,
  password: "@dm1nt@Dev",
  database: db.base,
  charset: "utf8mb4",
  // collation: 'utf8mb4_general_ci',
  acquireTimeout: 3000,
  multipleStatements: true,
});

const formatThaiDate = (dateString) => {
  if (!dateString) return "-";

  const date = new Date(dateString);

  const day = date.getDate().toString().padStart(2, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const year = (date.getFullYear() + 543).toString();

  const time = date.toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
  });

  return `${day}/${month}/${year} ${time}`;
};

const scheduleTask = () => {
  //0 * * * * for prod
  //*/15 * * * * * forcheck
  //0 9 * * * run task every 9AM
  cron.schedule("0 6 * * *", async () => {
    try {
      let currentDate = new Date().toLocaleDateString("th-TH");
      pool.getConnection((err, connection) => {
        if (err) {
          console.error("Error getting MySQL connection:", err);
          return;
        }
        let sql = `
            SELECT tb4.project_name, tb3.site_name, tb2.device_name, tb2.device_number, tb2.latitude, tb2.longtitude, tb1.offline_date
            FROM ${db["base"]}.tb_history_offline AS tb1
            LEFT JOIN ${db["base"]}.tb_device AS tb2 ON tb2.mac_address = tb1.mac_address
            LEFT JOIN ${db["base"]}.tb_site AS tb3 ON tb3.site_table_uuid = tb2.site_table_uuid
            LEFT JOIN  ${db["base"]}.tb_project AS tb4 ON tb4.project_table_uuid = tb3.project_table_uuid
            WHERE tb1.online_date IS NULL
            ORDER BY tb1.offline_date ASC; 
          `;
        connection.query(sql, (err, res) => {
          if (err) {
            console.error("Database failed:", err);
          } else {
            if (res.length > 0) {
              const emailContents = res.map((result, index) => {
                return `
              <p>${index + 1}. โครงการ: ${result.project_name || "-"}</p>
              <p>ไซต์: ${result.site_name || "-"}</p>
              <p>ชื่อกล้อง: ${result.device_name || "-"}</p> 
              <p>หมายเลขกล้อง: ${result.device_number || "-"}</p>
              <p>ตำแหน่ง: ${result.latitude || "-"}, ${result.longtitude || "-"}</p>
              <p>เวลาที่ออฟไลน์: ${formatThaiDate(result.offline_date)}</p>
              <br/>
              `;
              });
              const emailHTML = `
      <html>
        <body>
            <p>แจ้งเตือนกล้องวงจรปิดออฟไลน์ ประจำวันที่ ${currentDate} ประกอบด้วย</p>
            ${emailContents.join("")}

        </body>
      </html>
    `;

              const transporter = nodemailer.createTransport({
                host: "gmail",
                service: "Gmail",
                auth: {
                  user: process.env.EMAIL,
                  pass: process.env.EMAIL_PASSWORD,
                },
              });

              // Define the email options
              const mailOptions = {
                from: "Developer Team <devteam@thaiakitech.com>", // ผู้ส่ง
                to: ["devteam@thaiakitech.com"], // ผู้รับ
                subject: `แจ้งเตือนกล้องวงจรปิดออฟไลน์ ประจำวันที่ ${currentDate}`, // หัวข้อ
                html: emailHTML,
              };

              // Send the email

              transporter.sendMail(mailOptions, (error, info) => {
                if (error) {
                  console.error("Error sending email: ", error);
                  res.status(500).json({ error: "An error occurred while sending the email" });
                } else {
                  console.log("Email sent: " + info.response);
                  res.status(200).json({ message: "Email sent successfully" });
                }
              });
            }

            // if (res.length > 0) {
            //   const messages = res.map((item) => {
            //     return `แจ้งเตือนกล้องออฟไลน์ประจำวันที่ ${currentDate}\n     ไซต์: ${item.site_name || "-"}\n     กล้อง: ${item.device_name || "-"}\n     พิกัด: ${item.latitude || "-"}, ${item.longtitude || "-"}\n     วันที่ออฟไลน์: ${formatThaiDate(item.offline_date)}`;
            //           });
            //   sendMessagesSequentially(messages);
            // } else {
            //   const text = `แจ้งเตือนกล้องออฟไลน์ประจำวันที่ ${currentDate}\n     ไม่มีกล้องออฟไลน์`;
            //   notifyTelegram(text);
            // }
          }
        });
        connection.release();
      });
    } catch (error) {
      console.error("Error:", error);
    }
  });
};

module.exports = {
  scheduleTask,
};
