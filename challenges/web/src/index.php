<!DOCTYPE HTML>
<html>
<body>
    <h1> Web Challenges 1 </h1>
    <form method = "POST" enctype = "multipart/form-data">
        <input type = "file" name = "file">
        <button type = "submit">upload</button> 
    </form>
    <?php
    if(isset($_FILES['file'])){
        $dir = '/var/www/html/uploads/';
        $file = basename($_FILES['file']['name']);
        
        // Vuln here: MIME file check only, not checking .php file
        // Solve: using burp suite, change "Content-Type" to "image/jpeg" for pass
        if ($_FILES['file']['type'] == "image/jpeg"){
            if(move_uploaded_file($_FILES['file']['tmp_name'], $dir, $file)){
                echo "upload success: <a href='uploads/$file'>$file</a>";
            }
        }
        else {
            echo " Failed! jpeg files only.";  // Fake 
            }
    }
    ?>
</body>
</html>